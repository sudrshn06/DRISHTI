"""Store optional officer food context without rewriting existing inspections."""
from alembic import op
import sqlalchemy as sa

revision = "20261224_food_context"
down_revision = "20260828_stage15"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("inspections", sa.Column("food_context", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("inspections", "food_context")
