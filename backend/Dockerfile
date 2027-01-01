FROM python:3.13-slim@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f AS runtime

# Set working directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

# Copy and install Python dependencies first (layer caching)
COPY requirements.txt requirements-linux.lock ./
RUN pip install --no-cache-dir -r requirements.txt -r requirements-linux.lock && pip check

RUN useradd --create-home --uid 10001 --user-group drishti
ENV HOME=/home/drishti PYTHONDONTWRITEBYTECODE=1
COPY alembic.ini ./
COPY alembic/ ./alembic/
COPY app/ ./app/
USER drishti
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]

FROM runtime AS release
ENV APP_ENV=production DRISHTI_RELEASE=true
