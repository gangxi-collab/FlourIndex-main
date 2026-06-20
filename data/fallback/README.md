# 엑셀 폴백 디렉터리

자동연결(ECOS·KOSIS·관세청 OpenAPI)이 실패하거나 인증키가 없을 때, 수집 오케스트레이터는
이 폴더의 표준 양식 파일을 읽어 동일한 `Observation` 으로 적재합니다 (설계 원칙: Dual Path).

## 파일 규칙

- 파일명 = `<seriesId>.xlsx` 또는 `<seriesId>.csv`
- 시리즈 ID: `flour_index`, `fx_krw_usd`, `wheat_import_cnf`, `flour_cpi`, `wheat_fut`, `bdi`
- 컬럼: `date`(YYYY-MM 또는 YYYY-MM-DD) + `value` (원맥은 `cnf_usd_ton` 도 허용)

예) `wheat_fut.csv`
```
date,value
2024-11,315
2024-12,318
```

> 경로는 `INGEST_FALLBACK_DIR` 환경변수로 변경할 수 있습니다(미설정 시 이 폴더).
> CBOT 소맥선물·BDI 해상운임은 무료 공식 API가 없어 엑셀 폴백을 기본 권장합니다.
