from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from api import predict, hello

app = FastAPI()

ALLOWED_ORIGINS = [
    "http://3.36.114.229:8000"  
]

# ✅ AWS EC2 퍼블릭 IP (프록시 서버)
ALLOWED_IPS = ["3.36.114.229"]



# CORS 설정
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def allow_only_aws(request: Request, call_next):
    client_ip = request.client.host
    if client_ip not in ALLOWED_IPS:
        return JSONResponse(status_code=403, content={"detail": "Access forbidden"})
    return await call_next(request)


# StaticFiles
app.mount("/static", StaticFiles(directory="app/static"), name="static")

# 라우터 등록
app.include_router(hello.router)
app.include_router(predict.router)
