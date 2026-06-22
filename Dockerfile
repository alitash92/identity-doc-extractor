# ID-Verify — CPU/mock image (the default; runs everywhere, no keys, no GPU)
#
# Production GPU target is documented in docker-compose.yml: same app, built
# FROM an nvidia/cuda base with the [gpu] extra and the NVIDIA runtime.
FROM python:3.11-slim

WORKDIR /app

COPY pyproject.toml README.md ./
COPY src ./src
COPY fixtures ./fixtures
COPY web ./web
COPY scripts ./scripts

RUN pip install --no-cache-dir .

ENV MOCK_MODE=true \
    PORT=8000

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/v1/health')"

CMD ["uvicorn", "idverify.api.main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8000"]
