FROM python:3.12-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    SERVER_URL=http://127.0.0.1:8000

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./backend/
COPY agent/ ./agent/
COPY crypto/ ./crypto/
COPY web/assets/vienna-trees.json.gz ./web/assets/vienna-trees.json.gz
COPY start_agent.sh ./start_agent.sh
RUN chmod +x ./start_agent.sh

EXPOSE 8000
CMD ["./start_agent.sh"]
