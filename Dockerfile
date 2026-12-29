FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM python:3.14-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DATA_DIR=/app/data
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
ARG VISION_MODEL=clip-int8
ENV VISION_MODEL=${VISION_MODEL}
COPY backend/download.py backend/download.py
RUN python backend/download.py
COPY backend/ backend/
COPY --from=web /web/dist ./frontend/dist
RUN useradd --create-home campus && mkdir -p /app/data && chown campus:campus /app/data
USER campus
EXPOSE 8000
CMD ["sh","-c","exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --proxy-headers"]
