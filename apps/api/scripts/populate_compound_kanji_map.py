#!/usr/bin/env python3
"""
Populate the compound_kanji_map table for fast kanji→compounds lookups.
Run this after migrating the schema.
"""

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import select

from app.core.db import SessionLocal, engine
from app.models import Base, Compound, CompoundKanjiMap


async def populate_map():
    """Create compound_kanji_map entries."""
    async with SessionLocal() as session:
        # First, ensure the table exists
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        
        print("Fetching all compounds...")
        res = await session.execute(select(Compound))
        compounds = res.scalars().all()
        
        print(f"Found {len(compounds)} compounds")
        print("Creating kanji→compound index...")
        
        count = 0
        for compound in compounds:
            try:
                kanji_sequence = json.loads(compound.kanji_sequence or "[]")
                for kanji_char in kanji_sequence:
                    # Check if entry already exists
                    existing = await session.execute(
                        select(CompoundKanjiMap).where(
                            (CompoundKanjiMap.kanji == kanji_char)
                            & (CompoundKanjiMap.compound_id == compound.id)
                        )
                    )
                    if existing.scalar_one_or_none() is None:
                        session.add(
                            CompoundKanjiMap(kanji=kanji_char, compound_id=compound.id)
                        )
                        count += 1
            except Exception as e:
                print(f"Error processing compound {compound.id}: {e}")
                continue
        
        await session.commit()
        print(f"✓ Created {count} kanji→compound mappings")


async def main():
    try:
        await populate_map()
    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
