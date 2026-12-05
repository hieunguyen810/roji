"""Add compound_kanji_map normalized index table.

Revision ID: 001_add_compound_kanji_map
Revises: 
Create Date: 2026-11-14 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '001_add_compound_kanji_map'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Create compound_kanji_map table for fast lookups."""
    op.create_table(
        'compound_kanji_map',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('kanji', sa.String(4), nullable=False),
        sa.Column('compound_id', sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(['compound_id'], ['compounds.id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(
        'ix_compound_kanji_map_kanji',
        'compound_kanji_map',
        ['kanji'],
        unique=False
    )
    op.create_index(
        'ix_compound_kanji_map_compound_id',
        'compound_kanji_map',
        ['compound_id'],
        unique=False
    )


def downgrade() -> None:
    """Drop compound_kanji_map table."""
    op.drop_index('ix_compound_kanji_map_compound_id', table_name='compound_kanji_map')
    op.drop_index('ix_compound_kanji_map_kanji', table_name='compound_kanji_map')
    op.drop_table('compound_kanji_map')
