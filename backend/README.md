# FastAPI + uv 백엔드 서버

간단하고 빠른 개발 경험을 목표로 **FastAPI**와 **uv**(초고속 Python 패키지 관리자/런처)를 사용한 백엔드 템플릿용 README입니다. 프로젝트 이름/설정은 필요에 맞게 바꾸세요.

---

## ✅ 핵심 요약

* **언어/런타임:** Python 3.11+
* **웹 프레임워크:** FastAPI
* **ASGI 서버:** Uvicorn
* **패키지/런처:** uv
* **코드 품질:** Ruff (lint/format), MyPy (선택 사항)
* **테스트:** Pytest

---

## 🚀 빠른 시작

```bash
# 0) uv 설치 (이미 설치되어 있다면 건너뜀)
# macOS/Linux (예: Homebrew)
# brew install uv
# Windows: winget install astral-sh.uv

uv sync
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000

```

> **참고**: uv는 `uv run <cmd>`로 격리된 실행 환경을 자동 관리합니다. 가상환경을 수동으로 활성화할 필요가 없습니다.

---

## 📁 프로젝트 구조(예시)

```
backend/
├─ app/
│  ├─ __init__.py
│  ├─ main.py            # FastAPI 앱 엔트리 포인트
│  ├─ api/
│  │  ├─ __init__.py
│  │  └─ v1/
│  │     ├─ __init__.py
│  │     └─ routes.py    # 라우터 모듈
│  ├─ core/
│  │  ├─ config.py       # 설정/환경 변수 로딩
│  │  └─ logging.py      # 로깅 설정
│  ├─ models/            # (선택) pydantic/ORM 모델
│  └─ services/          # (선택) 비즈니스 로직
├─ tests/
│  └─ test_health.py
├─ .env.example
├─ pyproject.toml        # uv가 관리하는 의존성/툴링 설정
└─ README.md
```

---

## 🧩 최소 구현 예시

**app/main.py**

```python
from fastapi import FastAPI
from app.api.v1.routes import router as api_router

app = FastAPI(title="Backend API", version="0.1.0")

@app.get("/health")
def health():
    return {"status": "ok"}

app.include_router(api_router, prefix="/api/v1")
```

**app/api/v1/routes.py**

```python
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

class EchoIn(BaseModel):
    message: str

class EchoOut(BaseModel):
    echoed: str

@router.post("/echo", response_model=EchoOut)
async def echo(payload: EchoIn) -> EchoOut:
    return EchoOut(echoed=payload.message)
```

**app/core/config.py**

```python
from pydantic import BaseSettings

class Settings(BaseSettings):
    ENV: str = "dev"
    APP_NAME: str = "Backend API"

    class Config:
        env_file = ".env"
        case_sensitive = True

settings = Settings()
```

**tests/test\_health.py**

```python
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
```

**.env.example**

```
ENV=dev
APP_NAME=Backend API
```

---

## 🧪 테스트 & 품질 도구

```bash
# 테스트
uv run pytest -q

# 린트/포맷 (Ruff는 포맷팅도 지원)
uv run ruff check .
uv run ruff format .

# (선택) 정적 타입체크
uv run mypy app
```

**권장 Ruff 설정 (pyproject.toml 일부)**

```toml
[tool.ruff]
line-length = 100
lint.select = ["E", "F", "I", "UP", "B"]
```

---

## 🔧 환경 변수 & 설정

* `.env` 파일을 루트에 두고 **민감정보는 커밋 금지**
* `app/core/config.py`에서 기본값과 타입을 정의하고, 런타임에 `Settings()`로 로드

실행 시 다른 `.env`를 사용하고 싶다면:

```bash
ENV_FILE=.env.prod uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
```

> `Settings`에서 `env_file`을 동적으로 바꾸려면 실행 스크립트나 런처에서 환경변수를 읽어 분기하세요.

---

## 🗂 의존성 관리 (uv)

* `uv add <pkg>`: 의존성 추가 (자동으로 `pyproject.toml`/락 파일 관리)
* `uv remove <pkg>`: 의존성 제거
* `uv run <cmd>`: 격리된 환경에서 커맨드 실행
* `uv lock`: 락 파일 재생성/업데이트

> 팀 개발 시, 락 파일을 커밋하여 동일한 해상 의존성을 보장하세요.

---

## 🐳 Docker (선택)

**Dockerfile**

```dockerfile
FROM python:3.11-slim
WORKDIR /app

# 시스템 의존성
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential && rm -rf /var/lib/apt/lists/*

# uv 설치
RUN pip install --no-cache-dir uv

# 프로젝트 파일 복사
COPY pyproject.toml uv.lock* ./
RUN uv pip install --no-cache .  # 또는 uv로 lock 기반 설치

COPY . .

EXPOSE 8000
CMD ["uv", "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

**빌드 & 실행**

```bash
docker build -t backend:latest .
docker run --rm -p 8000:8000 --env-file .env backend:latest
```

> 컨테이너에서 `uv`를 사용하면 실행/설치가 빨라집니다.

---

## 📜 스크립트(선택, Makefile 예시)

**Makefile**

```makefile
.PHONY: run dev test lint fmt typecheck

run:
	uv run uvicorn app.main:app --host 0.0.0.0 --port 8000

dev:
	uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

test:
	uv run pytest -q

lint:
	uv run ruff check .

fmt:
	uv run ruff format .

typecheck:
	uv run mypy app
```

---

## 🔐 보안 체크리스트

* [ ] 기본 응답에 민감정보 포함 금지 (예: 에러에 스택트레이스 노출 X)
* [ ] CORS 정책 최소화/화이트리스트화
* [ ] 의존성 정기 업데이트 (`uv lock`)
* [ ] 요청/응답 스키마(Pydantic)로 유효성 검증
* [ ] 구조화 로깅(JSON) 및 요청 ID 추적

---

## 🧭 API 문서 & 예시 호출

* 자동 문서: `/docs`, `/redoc`
* cURL 예시:

```bash
curl -X GET http://localhost:8000/health

curl -X POST http://localhost:8000/api/v1/echo \
  -H "Content-Type: application/json" \
  -d '{"message":"hello"}'
```

---

## 📦 배포 팁

* 프로덕션에서는 `--reload` 제거, 워커 프로세스 수 조정 (예: `--workers 2`)
* 리버스 프록시(Nginx/Caddy) 앞단에서 TLS 종료 및 압축
* 헬스체크/레디니스 엔드포인트를 오케스트레이션(K8s, ECS 등)과 연동

---

## 📝 라이선스

프로젝트 정책에 맞게 `LICENSE` 파일을 추가하세요.
