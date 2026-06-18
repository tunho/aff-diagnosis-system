# DETR 아키텍처 (외부 코드 — 본 저장소에서 제외)

AFF 검출 모델은 [facebookresearch/detr](https://github.com/facebookresearch/detr)의
DETR 아키텍처를 사용합니다. 해당 코드는 본인이 작성한 것이 아니므로 본 저장소에 포함하지 않았습니다.

실제 추론 실행 시에는 위 저장소의 detr 구현을 `net/detr/`에 배치해야 하며,
학습된 모델 가중치(`model/*.pth`)는 연구실 자산으로 별도 제공됩니다.
