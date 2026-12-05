
from app.database import engine, Base
from app import models

print("Creating database tables...")

Base.metadata.create_all(bind=engine)

print("Database tables created successfully!")
