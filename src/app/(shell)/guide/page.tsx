// 사용 설명서 — 방법론 + 구현 + 화면 읽는 법을 일반인 눈높이로 결합한 정적 가이드.
// 헌법 제16조: 디자인 토큰·fi-* 클래스만 사용. 데이터 비의존(항상 렌더).
import { Icon } from "@/components/ui/Icon";

export const metadata = { title: "사용 설명서 — 밀가루지수 예측" };

export default function GuidePage() {
  return (
    <>
      <div className="fi-page-intro">
        <h1 className="fi-page-h">사용 설명서</h1>
        <p className="fi-page-d">
          이 시스템이 무엇을 하고, 화면의 숫자를 어떻게 읽고, 어떻게 활용하는지 한 곳에 정리했습니다.
        </p>
      </div>

      {/* ── 한눈에 ── */}
      <div className="fi-alert fi-alert-info" role="note" style={{ marginBottom: "var(--space-4)" }}>
        <Icon name="info" />
        <div>
          <div className="fi-alert-title">이 시스템 한 줄 요약</div>
          국제 밀(원맥)·환율·운임이 <strong>3~6개월 먼저</strong> 움직이고, 그 원가가 국내 밀가루
          출고가에 시차를 두고 반영됩니다. 이 시스템은 그 선행 신호를 읽어{" "}
          <strong>통계 발표 전에 밀가루 가격(지수)을 미리 추정</strong>하고, 얼마나 믿을 수 있는지까지
          함께 보여줍니다.
        </div>
      </div>

      {/* ── 1. 왜 예측이 가능한가 ── */}
      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="핵심 원리">
        <div className="fi-card-eyebrow">핵심 원리</div>
        <div className="fi-card-title" style={{ marginBottom: "var(--space-2)" }}>
          밀가루 가격은 왜 미리 알 수 있을까?
        </div>
        <p style={{ fontSize: "var(--text-sm)", lineHeight: "var(--leading-relaxed)", color: "var(--color-gray-700)" }}>
          밀가루의 원료인 <strong>원맥은 보통 2~4개월 전에 계약·선적</strong>되어 들어옵니다. 즉
          가까운 미래의 원가는 사실상 <strong>이미 정해져 있습니다</strong>. 또 국제 곡물·환율 같은
          선행 신호가 먼저 움직이므로, 이를 읽으면 통계청·한국은행이 가격을 발표하기 전에 방향과 폭을
          가늠할 수 있습니다.
        </p>
        <p style={{ fontSize: "var(--text-sm)", lineHeight: "var(--leading-relaxed)", color: "var(--color-gray-700)", marginTop: "var(--space-2)" }}>
          한 가지 함정은 <strong>“오를 때는 빨리, 내릴 때는 천천히”</strong>(가격 하방경직성)입니다.
          국제 시세가 내려도 국내 출고가는 더디게 내립니다. 이 시스템은 이 비대칭을 따로 교정합니다.
        </p>
      </section>

      {/* ── 2. 화면 읽는 법 ── */}
      <div className="fi-sub-h">화면별 사용법 — 어디서 무엇을 보나</div>

      {/* 대시보드 */}
      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="대시보드 읽는 법">
        <div className="fi-card-head">
          <div className="fi-card-title">① 대시보드 — 한눈에 보는 현재·전망</div>
          <span className="fi-badge fi-badge-info">메인</span>
        </div>
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" style={{ width: "180px" }}>화면 항목</th>
                <th scope="col">뜻 / 읽는 법</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>현재 밀가루지수</strong></td>
                <td>가장 최근에 확정된 지수(2020년=100 기준). 100보다 크면 2020년보다 비싸다는 뜻.</td>
              </tr>
              <tr>
                <td><strong>익월 예측 (h+1)</strong></td>
                <td>다음 달 예상 지수와 현재 대비 증감률. <span className="fi-mono">▲</span> 상승 · <span className="fi-mono">▼</span> 하락.</td>
              </tr>
              <tr>
                <td><strong>3개월 예측 (h+3)</strong></td>
                <td>3개월 뒤 전망. 구매·재고 의사결정의 핵심 구간.</td>
              </tr>
              <tr>
                <td><strong>데이터 신선도</strong></td>
                <td><span className="fi-mono">6/11 정상</span>처럼 표시. 자동 수집·업로드된 데이터가 얼마나 최신인지. 낮으면 점검·업로드 필요.</td>
              </tr>
              <tr>
                <td><strong>통합판정 배지</strong></td>
                <td>
                  원가 모델과 선행지표 모델의 의견 차이를 4단계로:{" "}
                  <span className="fi-badge fi-badge-success">AGREE 일치</span>{" "}
                  <span className="fi-badge fi-badge-info">NEAR 근접</span>{" "}
                  <span className="fi-badge fi-badge-warning">DIVERGE 괴리</span>{" "}
                  <span className="fi-badge fi-badge-danger">CONFLICT 충돌</span>. 괴리·충돌이면 확정 원가를 우선하고 사람의 검토를 권합니다.
                </td>
              </tr>
              <tr>
                <td><strong>MIDAS 일별환율 반영</strong></td>
                <td>월간 환율이 발표되기 전, <strong>최근 일별 환율</strong>까지 당겨 반영했다는 표시(예: +1.7%). 가장 신선한 환율 정보가 현재월 추정에 들어갑니다.</td>
              </tr>
              <tr>
                <td><strong>예측 경로 차트</strong></td>
                <td>검은 선=실측, 파란 선=기준 전망(Base), 점선=상방/하방, 옅은 띠=<strong>95% 신뢰구간</strong>(이 범위 안에 들어올 가능성이 높음).</td>
              </tr>
              <tr>
                <td><strong>시나리오 예측표</strong></td>
                <td>시점(h)별 <strong>하방(Bear)·기준(Base)·상방(Bull)</strong> 세 갈래. 보수적으로 보려면 상방, 낙관적으론 하방을 참고.</td>
              </tr>
              <tr>
                <td><strong>주요 동인 (Driver)</strong></td>
                <td>이번 예측을 움직인 요인 상위 5개와 비중(%). “왜 이런 예측이 나왔는지”를 설명.</td>
              </tr>
              <tr>
                <td><strong>급변동 플래그</strong></td>
                <td>원맥·환율·국제 소맥·유가가 임계 이상 출렁이면 경고. 3~4개월 뒤 출고가 영향 신호.</td>
              </tr>
              <tr>
                <td><strong>AI 분석</strong></td>
                <td>버튼을 누르면 위 수치를 근거로 요약·리스크·권고를 글로 정리해 줍니다(참고용).</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="fi-hint" style={{ marginTop: "var(--space-2)" }}>
          h는 horizon(시점). <span className="fi-mono">h+1</span>=1개월 후, <span className="fi-mono">h-1</span>=발표 직전 사전산출, <span className="fi-mono">h 0</span>=현재월 추정(Nowcast).
        </p>
      </section>

      {/* 예측 상세 */}
      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="예측 상세 읽는 법">
        <div className="fi-card-head">
          <div className="fi-card-title">② 예측 상세 — 누가 이 예측을 만들었나</div>
          <span className="fi-badge fi-badge-neutral">분해</span>
        </div>
        <p style={{ fontSize: "var(--text-sm)", lineHeight: "var(--leading-relaxed)", color: "var(--color-gray-700)", marginBottom: "var(--space-3)" }}>
          예측은 성격이 다른 세 모델(트랙)을 가중 결합해 만듭니다. 이 화면에서 각 트랙이 과거 데이터를
          얼마나 잘 맞췄는지(<strong>MAPE</strong>, 낮을수록 정확)를 비교하고, 카드를 눌러 그래프에서
          해당 선을 강조해 볼 수 있습니다.
        </p>
        <div className="fi-grid fi-g3">
          <div className="fi-card" style={{ background: "var(--color-track-a-bg)" }}>
            <div className="fi-card-eyebrow" style={{ color: "var(--color-track-a)" }}>트랙 A · 원가</div>
            <div style={{ fontSize: "var(--text-sm)", color: "var(--color-gray-700)" }}>
              이미 들어온 원맥 원가로 출고가를 회계처럼 계산. <strong>가까운 시점</strong>에 강함.
            </div>
          </div>
          <div className="fi-card" style={{ background: "var(--color-track-b-bg)" }}>
            <div className="fi-card-eyebrow" style={{ color: "var(--color-track-b)" }}>트랙 B · 선행</div>
            <div style={{ fontSize: "var(--text-sm)", color: "var(--color-gray-700)" }}>
              국제 소맥·환율이 시차를 두고 출고가로 흘러드는 흐름을 추정. <strong>1~5개월</strong> 전망의 주력.
            </div>
          </div>
          <div className="fi-card" style={{ background: "var(--color-track-c-bg)" }}>
            <div className="fi-card-eyebrow" style={{ color: "var(--color-track-c)" }}>트랙 C · 관성</div>
            <div style={{ fontSize: "var(--text-sm)", color: "var(--color-gray-700)" }}>
              “가격은 잘 안 바뀐다”는 끈적임으로 베이스라인. 안전장치·계절 패턴 담당.
            </div>
          </div>
        </div>
        <div className="fi-alert fi-alert-info" style={{ marginTop: "var(--space-3)" }}>
          <Icon name="info" />
          <div>
            <strong>그래프 읽는 법</strong> — 세로 점선 왼쪽은 모델이 학습한 구간, 오른쪽은 모델이
            보지 못한 <strong>테스트 구간</strong>입니다. 오른쪽에서 예측선이 실측선을 잘 따라갈수록
            믿을 만한 모델입니다. 맨 아래 <strong>장기 예측(h+6~+18)</strong>은 참고용으로만 보세요.
          </div>
        </div>
      </section>

      {/* 백테스트 */}
      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="백테스트 읽는 법">
        <div className="fi-card-head">
          <div className="fi-card-title">③ 백테스트 — 이 예측을 믿어도 될까</div>
          <span className="fi-badge fi-badge-success">검증</span>
        </div>
        <p style={{ fontSize: "var(--text-sm)", lineHeight: "var(--leading-relaxed)", color: "var(--color-gray-700)", marginBottom: "var(--space-3)" }}>
          과거로 시계를 되돌려 “그때 이 모델이 있었다면 얼마나 맞췄을까”를 실측과 대조합니다
          (워크포워드 백테스트). 아래 지표로 신뢰도를 확인하세요.
        </p>
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" style={{ width: "170px" }}>지표</th>
                <th scope="col">읽는 법</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>앙상블 MAPE</strong></td>
                <td>평균 오차율(%). <strong>낮을수록 정확</strong>. 예: 1.1%면 평균 1.1% 빗나감.</td>
              </tr>
              <tr>
                <td><strong>벤치마크 게이트</strong></td>
                <td>단순 모델 5종(Naive·Seasonal·ETS·ARIMA·XGBoost)과 비교. 본 모델이 모두 이겨야 “운영 투입”. <span className="fi-hint">※ 가격이 매우 끈적여 단순 모델이 평탄 구간에선 강할 수 있음 — 진짜 가치는 전환점에서 드러남.</span></td>
              </tr>
              <tr>
                <td><strong>G4 비대칭 비율</strong></td>
                <td>하락 국면 오차 ÷ 상승 국면 오차. <strong>1.6 미만이면 통과</strong>. 이 시스템의 핵심 차별점(하락장에서만 틀리는 걸 방지).</td>
              </tr>
              <tr>
                <td><strong>5게이트 (G1~G5)</strong></td>
                <td>통계·정확도·신뢰구간·비대칭·경제해석 5축 점검. 하나라도 실패하면 보수적 모드로 전환 권고.</td>
              </tr>
              <tr>
                <td><strong>시점별 정확도</strong></td>
                <td>h+1·h+3·h+5 각각의 오차율과 목표치. 가까운 시점일수록 정확합니다.</td>
              </tr>
              <tr>
                <td><strong>DriftMonitor</strong></td>
                <td>최근 예측 vs 실제를 비교해 임계(±1.0%)를 넘으면 “임계초과” 표시. 연속 초과 시 모델 재조정 신호.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="fi-hint" style={{ marginTop: "var(--space-2)" }}>
          상단의 가중치 슬라이더(A/B/C)와 “비대칭 보정” 스위치를 바꾸면 차트·지표가 즉시 갱신됩니다 —
          직접 만져보며 각 트랙의 영향을 체감해 보세요.
        </p>
      </section>

      {/* 데이터 */}
      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="데이터 읽는 법">
        <div className="fi-card-head">
          <div className="fi-card-title">④ 데이터 수집 · 수집 관리</div>
          <span className="fi-badge fi-badge-neutral">입력</span>
        </div>
        <p style={{ fontSize: "var(--text-sm)", lineHeight: "var(--leading-relaxed)", color: "var(--color-gray-700)" }}>
          예측의 재료가 되는 데이터의 상태를 봅니다. <strong>자동</strong>은 ECOS(한국은행)·관세청에서
          자동 수집(PPI 밀가루·환율·밀가루 CPI·원맥 CNF·국제 소맥·국제유가), <strong>수동</strong>은
          공식 무료 API가 없어 엑셀로 올리는 항목(BDI 해상운임·제분협회 출고가·자사 출고단가·재고일수·
          가공마진)입니다. 표준 양식을 내려받아 채운 뒤 “업로드 대상 시리즈”에서 올리면 됩니다.
          “수집 관리”에서는 자동 수집 주기와 이력·재수집을 관리합니다.
        </p>
      </section>

      {/* ── 3. 예측이 만들어지는 과정 (방법론 목차) ── */}
      <div className="fi-sub-h">예측이 만들어지는 과정 (방법론 단계별)</div>
      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="방법론 단계">
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" style={{ width: "150px" }}>단계</th>
                <th scope="col">쉬운 설명</th>
                <th scope="col" style={{ width: "190px" }}>이 시스템의 구현</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>예측 대상</strong></td>
                <td>한국은행 PPI 밀가루 지수를 h-1~+5(과거 직전~5개월 후)로 예측</td>
                <td className="fi-td-muted">7개 시점 산출</td>
              </tr>
              <tr>
                <td><strong>모델 구성</strong></td>
                <td>원가·선행·관성 세 모델 분업</td>
                <td className="fi-td-muted">트랙 A(재고가중 원가) · B(ARDL-ECM) · C(Holt-Winters)</td>
              </tr>
              <tr>
                <td><strong>Nowcasting</strong></td>
                <td>아직 발표 안 된 이번 달을 실시간 추정</td>
                <td className="fi-td-muted">일별 환율(MIDAS)+원가직접+공통요인</td>
              </tr>
              <tr>
                <td><strong>통합 판정</strong></td>
                <td>원가·선행 모델 의견차를 4단계로 조율</td>
                <td className="fi-td-muted">z점수 4-Mode + 시점별 가중</td>
              </tr>
              <tr>
                <td><strong>비대칭 보정</strong></td>
                <td>“내릴 땐 천천히”를 반영해 하락장 과대예측 교정</td>
                <td className="fi-td-muted">비대칭 오차수정 + 정책 더미</td>
              </tr>
              <tr>
                <td><strong>시나리오·신뢰구간</strong></td>
                <td>상·중·하 세 갈래 + 95% 범위</td>
                <td className="fi-td-muted">3시나리오 + Conformal 95%</td>
              </tr>
              <tr>
                <td><strong>검증</strong></td>
                <td>단순 모델보다 나은지, 5가지 품질 기준 통과하는지 점검</td>
                <td className="fi-td-muted">5벤치마크 + 5게이트(G1~G5)</td>
              </tr>
              <tr>
                <td><strong>운영</strong></td>
                <td>매주 자동 실행, 발표값과 비교하며 스스로 점검</td>
                <td className="fi-td-muted">주 1회 스케줄 + DriftMonitor</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ── 4. 실무 활용 ── */}
      <div className="fi-sub-h">이렇게 활용하세요</div>
      <div className="fi-grid fi-g3" style={{ marginBottom: "var(--space-4)" }}>
        <div className="fi-card">
          <div className="fi-card-eyebrow">구매·원가</div>
          <div style={{ fontSize: "var(--text-sm)", color: "var(--color-gray-700)", lineHeight: "var(--leading-normal)" }}>
            h+1~h+3 상승 전망 + 급변동 플래그가 켜지면 <strong>선구매·재고 확대</strong>를 검토.
          </div>
        </div>
        <div className="fi-card">
          <div className="fi-card-eyebrow">판가 전략</div>
          <div style={{ fontSize: "var(--text-sm)", color: "var(--color-gray-700)", lineHeight: "var(--leading-normal)" }}>
            상방(Bull) 시나리오와 신뢰구간 상단을 근거로 <strong>가격 인상 시점·폭</strong>을 사전 협의.
          </div>
        </div>
        <div className="fi-card">
          <div className="fi-card-eyebrow">리스크 관리</div>
          <div style={{ fontSize: "var(--text-sm)", color: "var(--color-gray-700)", lineHeight: "var(--leading-normal)" }}>
            통합판정이 DIVERGE/CONFLICT면 <strong>사람이 직접 검토</strong>, AI 분석으로 리스크 요약 확인.
          </div>
        </div>
      </div>

      {/* ── 5. 용어 사전 ── */}
      <div className="fi-sub-h">한 줄 용어 사전</div>
      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="용어 사전">
        <div className="fi-table-wrap">
          <table>
            <tbody>
              <tr><td style={{ width: "160px" }}><strong>지수(2020=100)</strong></td><td>2020년 가격을 100으로 둔 상대 가격. 116이면 16% 비쌈.</td></tr>
              <tr><td><strong>MAPE</strong></td><td>평균 절대 백분율 오차. 낮을수록 정확.</td></tr>
              <tr><td><strong>앙상블</strong></td><td>여러 모델을 가중 결합한 최종 예측.</td></tr>
              <tr><td><strong>Nowcast</strong></td><td>아직 발표 안 된 현재 시점의 실시간 추정.</td></tr>
              <tr><td><strong>신뢰구간(95%)</strong></td><td>실제값이 이 범위 안에 들어올 가능성이 높은 구간.</td></tr>
              <tr><td><strong>하방경직성</strong></td><td>오를 땐 빨리, 내릴 땐 천천히 움직이는 가격 성질.</td></tr>
              <tr><td><strong>ARDL·ECM</strong></td><td>선행지표가 시차를 두고 반영되는 흐름 + 장기 균형으로 되돌아오는 힘을 잡는 통계모델.</td></tr>
              <tr><td><strong>MIDAS</strong></td><td>월간 데이터에 더 잦은(일별) 데이터를 섞어 더 신선하게 추정하는 기법.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ── 6. 한계와 주의 ── */}
      <div className="fi-alert fi-alert-warning" role="alert">
        <Icon name="warn" />
        <div>
          <div className="fi-alert-title">꼭 알아둘 한계</div>
          <ul style={{ margin: "var(--space-1) 0 0", paddingLeft: "var(--space-5)", lineHeight: "var(--leading-relaxed)" }}>
            <li>예측은 <strong>참고 자료</strong>입니다 — 최종 의사결정은 사람이 합니다.</li>
            <li>가까운 시점(h+1~+3)은 정확하지만 <strong>먼 미래(h+6 이상)는 불확실</strong>(참고용).</li>
            <li>국제 <strong>선물 일별 데이터·일부 내부 데이터는 무료가 없어</strong> 환율 위주 보강·수동 업로드로 운영됩니다.</li>
            <li>전쟁·정책 같은 <strong>돌발 사건</strong>은 예측이 빗나갈 수 있어, 급변동·통합판정 경고를 함께 보세요.</li>
            <li>데이터가 쌓일수록 정확도는 좋아집니다(현재 2020년~ 기준).</li>
          </ul>
        </div>
      </div>

      {/* ── 7. 모델 한계 상세 분석 ── */}
      <div className="fi-sub-h">모델 한계 — 상세 분석</div>
      <p className="fi-hint" style={{ marginBottom: "var(--space-3)" }}>
        방법론은 모두 시스템에 반영했지만, “반영”과 “완전 정식화”는 다릅니다. 남은 한계를 네 갈래로
        솔직하게 정리합니다. (대부분 무료 데이터·전용 통계도구·시간이 채워지면 해소됩니다.)
      </p>

      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="한계 상세">
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" style={{ width: "150px" }}>분류</th>
                <th scope="col">한계 내용</th>
                <th scope="col" style={{ width: "150px" }}>해소 조건</th>
              </tr>
            </thead>
            <tbody>
              {/* A. 데이터 */}
              <tr>
                <td rowSpan={3}>
                  <span className="fi-badge fi-badge-warning">A. 데이터</span>
                </td>
                <td>국제 <strong>선물(CBOT) 일별 데이터가 무료로 없어</strong> MIDAS가 환율만 반영(경량판)</td>
                <td className="fi-td-muted">유료 시세 벤더 연동</td>
              </tr>
              <tr>
                <td><strong>BDI 해상운임·제분협회 출고가·내부 3종</strong>(자사 출고가·재고일수·마진)은 무료 API가 없어 수동 엑셀 업로드 대기(현재 미입력)</td>
                <td className="fi-td-muted">사내 시스템 연동·엑셀</td>
              </tr>
              <tr>
                <td>데이터가 <strong>약 6년치(2020~)</strong>로 짧아 머신러닝(XGBoost) 과적합·추정 불확실성</td>
                <td className="fi-td-muted">데이터 누적</td>
              </tr>

              {/* B. 계량모델 충실도 */}
              <tr>
                <td rowSpan={4}>
                  <span className="fi-badge fi-badge-info">B. 모델 충실도</span>
                </td>
                <td><strong>완전 VECM</strong>(다방정식 공적분)이 아닌 단일방정식 ARDL-ECM (핵심인 시차·균형복원은 구현)</td>
                <td className="fi-td-muted">전용 통계 엔진</td>
              </tr>
              <tr>
                <td><strong>재고회전 시차·가공마진·정책 사건</strong>이 실제 데이터가 아니라 통계적 추정(상관·잔차 기반)</td>
                <td className="fi-td-muted">실재고·마진·정책 데이터</td>
              </tr>
              <tr>
                <td><strong>계절 패턴</strong>은 밀가루가 약계절이라 거의 비활성(데이터가 계절적일 때만 작동)</td>
                <td className="fi-td-muted">강계절 품목 시 자동</td>
              </tr>
              <tr>
                <td>장기(h+6~) 선물커브는 실제 커브가 아닌 <strong>모멘텀 근사</strong>, ARIMA·XGBoost는 경량 구현</td>
                <td className="fi-td-muted">유료 데이터·전용 도구</td>
              </tr>

              {/* C. 구조적 */}
              <tr>
                <td rowSpan={2}>
                  <span className="fi-badge fi-badge-neutral">C. 구조적</span>
                </td>
                <td>가격 끈적임이 강해 <strong>단순 모델(Naive)이 평탄 구간에선 더 정확</strong> — 본 모델의 가치는 상승·전환 국면에서 드러남</td>
                <td className="fi-td-muted">본질적 특성</td>
              </tr>
              <tr>
                <td>정확도 목표치(MAPE)는 <strong>설계 목표</strong>이며 게이트 경계 여유가 크지 않아 주기적 재점검 필요</td>
                <td className="fi-td-muted">지속 모니터링</td>
              </tr>

              {/* D. 운영 */}
              <tr>
                <td rowSpan={2}>
                  <span className="fi-badge fi-badge-success">D. 운영</span>
                </td>
                <td>앙상블 <strong>가중치는 수동 최적화 고정</strong>(자동 분기 재조정은 미적용), DriftMonitor는 백테스트 기반</td>
                <td className="fi-td-muted">자동 재학습 파이프라인</td>
              </tr>
              <tr>
                <td>MIDAS는 화면 조회 시 <strong>외부 API 실시간 호출</strong>(실패 시 월간으로 안전 폴백), DB는 원격이라 첫 접속 지연 가능</td>
                <td className="fi-td-muted">캐시·근거리 DB</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="fi-alert fi-alert-info" style={{ marginTop: "var(--space-3)" }}>
          <Icon name="info" />
          <div>
            <strong>요약</strong> — 남은 한계의 뿌리는 ① 무료로 못 구하는 데이터, ② 단일 구현의 통계적
            한계, ③ 데이터 고유 특성 셋입니다. 핵심 골격(예측·검증·신뢰도)은 모두 작동하며,
            데이터·도구를 보강할수록 정밀도가 올라갑니다.
          </div>
        </div>
      </section>
    </>
  );
}
