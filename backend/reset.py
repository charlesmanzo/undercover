"""Reset the database to the business data in data/."""

from backend.db import database_path, seed

seed(database_path())
print(f"Reset {database_path()}")
