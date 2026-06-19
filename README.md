# AFF 진단 시스템 — 의료영상 AI 웹 진단 플랫폼

> 비전형적 대퇴골 골절(**AFF**, Atypical Femoral Fracture) 검출 딥러닝 모델을,
> 실제 임상에서 의료진이 사용할 수 있는 **웹 기반 진단 시스템**으로 구현한 풀스택 프로젝트입니다.

X-ray / DICOM 영상을 업로드하면 → ① 촬영 부위·자세 자동 분류 → ② 대퇴골 검출 → ③ AFF 병변 검출 및 시각화까지
3단계 AI 추론 파이프라인을 거쳐 결과를 의료영상 전용 뷰어 위에 표시합니다.

---

## 🧑‍💻 나의 역할 (Full-Stack)

이 프로젝트에서 **프론트엔드, 백엔드 추론 서버, 배포 전 과정**을 담당했습니다.

> **딥러닝 모델 학습·연구는 연구실(전북대 정형외과 연구실)에서 제공받았으며,
> 저는 그 모델을 "실제로 동작하는 웹 진단 제품"으로 만드는 시스템 엔지니어링을 담당**했습니다.
> 즉, 연구 결과물을 배포 가능한 서비스로 전환하는 것이 제 핵심 기여입니다.

| 영역 | 담당 내용 |
|------|-----------|
| **Frontend** | Vue 3 + TypeScript 의료영상 뷰어 전체 설계·구현 (27개 파일, 약 3,800 LOC) |
| **Backend** | FastAPI 추론 서버 및 3단계 모델 추론 파이프라인 통합·서빙 (약 650 LOC) |
| **Infra/Deploy** | AWS EC2 배포, Express 프록시 서버, CORS·IP 화이트리스트 접근 제어 |

---

## 🏗️ 시스템 아키텍처

```
┌─────────────────────┐      ┌──────────────────────┐      ┌─────────────────────────┐
│  Vue 3 Frontend     │      │  Express Proxy        │      │  FastAPI Inference       │
│  (DICOM Viewer)     │─────▶│  (server-front.js)    │─────▶│  Server (AWS EC2)        │
│  - DICOM 파싱/렌더   │ HTTP │  - 정적 서빙           │ HTTP │                          │
│  - Window/Level     │      │  - /upload/predict    │      │  ┌────────────────────┐  │
│  - 룰러 측정         │      │    백엔드로 프록시       │      │  │ 1. 부위/자세 분류   │  │
│  - Firebase 인증     │      └──────────────────────┘      │  │   (Swin Transformer)│  │
└─────────────────────┘                                     │  └─────────┬──────────┘  │
                                                            │  ┌─────────▼──────────┐  │
   업로드한 X-ray/DICOM ───────────────────────────────────▶│  │ 2. 대퇴골 검출       │  │
                                                            │  └─────────┬──────────┘  │
   결과 이미지(bbox) + 메타 ◀──────────────────────────────│  ┌─────────▼──────────┐  │
                                                            │  │ 3. AFF 병변 검출     │  │
                                                            │  │   (DETR / ResNet50) │  │
                                                            │  └────────────────────┘  │
                                                            └─────────────────────────┘
```

---

## ✨ 주요 기능

### 의료영상 뷰어 (Frontend)
- **DICOM 파싱 & 렌더링** — `dicom-parser`로 DICOM 태그/픽셀 데이터 파싱, Cornerstone·OpenSeadragon으로 대용량 영상 렌더링
- **Window / Level 조정** — 밝기·대비를 실시간 조절하는 의료영상 표준 도구 (`useWindowLevel`)
- **룰러 측정 도구** — DICOM `Pixel Spacing`을 읽어 화면상 거리를 **실제 mm 단위로 환산** 측정 (`useRuler`)
- **캔버스 변환** — 줌·패닝·리셋, 마우스 드리프트 보정 (`useCanvasTransform`, `useMouseManager`)
- **결과 캡처** — 진단 결과 화면 캡처 다이얼로그 (`CaptureDialog`)
- **인증** — Firebase Authentication 기반 로그인

### AI 추론 서버 (Backend)
- **3단계 추론 파이프라인** — `Study` 클래스로 영상 1건의 추론 흐름(분류→검출→병변검출)을 객체지향적으로 캡슐화
- **패치 기반 검출** — 고해상도 X-ray를 640px 패치로 분할 추론 후 좌표 복원 + NMS 후처리로 중복 박스 제거
- **결과 시각화** — 검출된 AFF 영역을 bbox로 그려 base64로 반환
- **접근 제어** — 지정 EC2 IP만 허용하는 미들웨어 + CORS 화이트리스트

---

## 🛠️ 기술 스택

**Frontend** Vue 3 (`<script setup>`) · TypeScript · Vite · Pinia · Vue Router · Tailwind CSS · Cornerstone · OpenSeadragon · dicom-parser · Firebase

**Backend** Python 3.11 · FastAPI · Uvicorn · PyTorch · torchvision · OpenCV · uv

**AI 모델** Swin Transformer V2 (부위 분류) · DETR + ResNet50 (AFF 검출)

**Infra** AWS EC2 · Express (프록시)

---

## 📁 프로젝트 구조

```
diagnosis/
├─ Diagnosis-System/      # Vue 3 프론트엔드 (의료영상 뷰어)
│  └─ src/
│     ├─ components/      # ViewerCanvas, ViewerSidebar, CaptureDialog ...
│     ├─ composables/     # useRuler, useWindowLevel, useCanvasTransform ...
│     ├─ lib/             # dicom 파싱, image/file IO
│     ├─ services/        # predictUploader (백엔드 연동)
│     ├─ stores/          # Pinia (auth, ui)
│     └─ firebase/        # 인증
└─ backend/               # FastAPI 추론 서버
   ├─ app/main.py         # 앱 엔트리, CORS·IP 미들웨어
   ├─ api/predict.py      # /upload/predict 엔드포인트
   ├─ core/               # Study 파이프라인, 모델 래퍼 (분류/검출)
   └─ net/detr/           # DETR 아키텍처 (Facebook 오픈소스)
```

---

## 🚀 실행 방법

### Backend
```bash
cd backend
uv sync
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
# 학습된 모델 가중치(model/*.pth)는 연구실 자산으로 레포에 포함되지 않습니다.
```

### Frontend
```bash
cd Diagnosis-System
npm install
npm run dev
```

---

## ⚖️ 저작권 및 데이터 관련 고지

- **초기 프로젝트 베이스 코드**(커밋 이력의 `init` 등)는 지도 교수님(Kyungsu-Lee)께서 제공해 주셨으며, 그 위에 **프론트엔드 뷰어·백엔드 추론 서버·배포를 제가 구현·확장**했습니다(전체 커밋의 대부분).
- **딥러닝 모델 가중치**(`backend/model/*.pth`)는 전북대 정형외과 연구실에서 제공받은 연구 자산으로, **본 저장소에 포함되어 있지 않습니다**(`.gitignore` 처리).
- **DETR 아키텍처**(`backend/net/detr/`)는 [Facebook DETR](https://github.com/facebookresearch/detr)의 오픈소스 코드를 사용했습니다.
- 학습·추론에 사용된 **환자 X-ray 영상은 개인정보 보호를 위해 일절 공개하지 않습니다**.
- 모델 연구·학습은 연구실의 성과이며, 본 저장소가 공개하는 것은 **추론 서버·뷰어·배포 등 시스템 구현 부분**입니다.

> ℹ️ Firebase 웹 설정 키는 클라이언트 공개용 키이나, 공개 저장소 운영 시에는 환경변수(`.env`)로 분리하는 것을 권장합니다.
