import type { OrderBookResponse, StatusResponse } from '../api'
import { deriveGates, type Tone } from '../gates'
import { floorInDollars } from '../priceTrust'
import { Link } from '../router'
import { CuratorReference } from './CuratorReference'
import { Stamp } from './ui'

interface SafetySummaryProps {
  status: StatusResponse | null
  orderbook: OrderBookResponse | null
  viewMode: 'user' | 'curator'
  onChangeView: (mode: 'user' | 'curator') => void
  refreshing?: boolean
  lastUpdated?: Date | null
  onRefresh?: () => void
}

interface Row {
  name: string
  sub: string
  metric: string
  note: string
  tone: Tone
  stamp: string
}

function buildRows(
  status: StatusResponse | null,
  orderbook: OrderBookResponse | null,
): Row[] {
  const g = deriveGates(status, orderbook)
  const authFirst = status?.assets.find((a) => a.key === 'authFirstFixture')
  const yusdc = status?.assets.find((a) => a.key === 'yusdcFixture')
  const authCode = authFirst?.assertAttestedErrorCode ?? 14
  const spread = g.spreadBps
  const floor = floorInDollars(status)
  return [
    {
      name: 'Circle Testnet USDC SAC',
      sub: 'Native Stellar Asset Contract · Gate 1',
      metric:
        g.gate1.tone === 'pass' ? '6/6 negative probes (#8)' : g.gate1.label,
      note: 'Rejects negative amounts before authorization.',
      tone: g.gate1.tone,
      stamp: g.gate1.tone === 'pass' ? 'PASS' : g.gate1.label,
    },
    {
      name: 'Auth-First Custom Token',
      sub: 'Calls require_auth() before amount validation',
      metric: status ? `Probe inconclusive (#${authCode})` : 'SYNCING',
      note: 'Cannot prove #8 ordering — refused fail-closed.',
      tone: status ? 'fail' : 'pending',
      stamp: status ? 'BLOCKED' : 'SYNCING',
    },
    {
      name: 'XLM/USDC ±2% bid depth',
      sub:
        spread !== null
          ? `Spread ${spread} bps (${(spread / 100).toFixed(2)}%) · Horizon /order_book`
          : 'Reading Horizon /order_book…',
      metric: `$${g.bidDepthDisplay} / ${floor}`,
      note:
        g.gate2.tone === 'pass'
          ? `Meets the contract's ${floor} minimum.`
          : `Thin liquidity — below the contract's ${floor} minimum.`,
      tone: g.gate2.tone,
      stamp: g.gate2.label,
    },
    {
      name: 'yUSDC demo market',
      sub: 'Demo token · we make up its buyer numbers so you can try a loan',
      metric:
        g.borrow.tone === 'pass'
          ? 'Quorum fresh & aligned'
          : g.borrow.tone === 'fail'
            ? `check_borrow #${yusdc?.checkBorrowErrorCode ?? '?'}`
            : 'SYNCING',
      note: yusdc?.checkBorrowErrorName
        ? `Live guard reverted: ${yusdc.checkBorrowErrorName}`
        : 'Reflector + keeper freshness checks.',
      tone: g.borrow.tone,
      stamp:
        g.borrow.tone === 'pass'
          ? 'OPEN'
          : g.borrow.tone === 'fail'
            ? 'HALTED'
            : 'SYNCING',
    },
  ]
}

const VERDICT_SENTENCE = {
  YES: 'Borrowing is open.',
  NO: 'Borrowing is blocked.',
  CHECKING: 'Reading Stellar Testnet…',
} as const

function ViewToggle({
  viewMode,
  onChangeView,
}: Pick<SafetySummaryProps, 'viewMode' | 'onChangeView'>) {
  const modes = [
    { id: 'user' as const, label: 'Plain English' },
    { id: 'curator' as const, label: 'Curator / Integrator' },
  ]
  return (
    <div className="seg" role="group" aria-label="Detail level">
      {modes.map((m) => (
        <button
          key={m.id}
          type="button"
          aria-pressed={viewMode === m.id}
          className={`seg-btn${viewMode === m.id ? ' active' : ''}`}
          onClick={() => onChangeView(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}

function NotXNotY() {
  return (
    <table className="scope-table">
      <caption className="sr-only">What Taron Finance is and is not</caption>
      <thead>
        <tr>
          <th scope="col">Taron Finance is</th>
          <th scope="col">Taron Finance is not</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>An atomic guard inside the borrow path</td>
          <td>An off-chain scanner that warns after funds leave</td>
        </tr>
        <tr>
          <td>
            Aimed at the <strong>~$10.12M–$11.09M</strong> 2026 classes:{' '}
            <span className="nowrap">R-XLM-001</span> YieldBlox +{' '}
            <span className="nowrap">R-XLM-013</span> Ultra/Aquarius
          </td>
          <td>
            Coverage for <span className="nowrap">R-XLM-012</span> CometDEX
            (excluded from P0)
          </td>
        </tr>
        <tr>
          <td>Testnet proof with live contracts</td>
          <td>A Blend fork or an audit certificate</td>
        </tr>
      </tbody>
    </table>
  )
}

export function SafetySummary(props: SafetySummaryProps) {
  const {
    status,
    orderbook,
    viewMode,
    onChangeView,
    refreshing = false,
    lastUpdated = null,
    onRefresh,
  } = props
  const g = deriveGates(status, orderbook)
  const rows = buildRows(status, orderbook)

  return (
    <section
      className="verdict"
      id="live-check"
      aria-labelledby="check-heading"
    >
      <div className="verdict-top">
        <h2 id="check-heading" className="verdict-title">
          Check Before You Deposit
        </h2>
        <p className="verdict-q">
          Safe to borrow against the yUSDC demo market right now?
        </p>
      </div>

      <div
        className={`verdict-field tone-${g.verdict.tone}`}
        aria-live="polite"
      >
        <span className="verdict-word">{g.verdict.answer}</span>
        <span className="verdict-sentence">
          {VERDICT_SENTENCE[g.verdict.answer]}
        </span>
        <span className="verdict-detail mono">{g.verdict.detail}</span>
      </div>

      <div className="verdict-tools">
        <ViewToggle viewMode={viewMode} onChangeView={onChangeView} />
        <span className="muted small">
          {lastUpdated
            ? `Synced ${lastUpdated.toISOString().slice(11, 19)} UTC · refreshes every 30s`
            : 'Connecting to Stellar Testnet…'}
        </span>
        {onRefresh && (
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh live testnet data"
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </div>

      <ul className="asset-list" aria-label="Live collateral verdicts">
        {rows.map((r) => (
          <li key={r.name} className={`asset-row tone-${r.tone}`}>
            <div className="asset-id">
              <div className="asset-name">{r.name}</div>
              <div className="asset-sub">{r.sub}</div>
            </div>
            <div className="asset-metric mono">{r.metric}</div>
            <div className="asset-note">{r.note}</div>
            <Stamp tone={r.tone}>{r.stamp}</Stamp>
          </li>
        ))}
      </ul>

      {viewMode === 'curator' && status && <CuratorReference status={status} />}

      <div className="verdict-foot">
        <NotXNotY />
        <Link to="/developers/code" className="btn btn-primary">
          See the integration code
        </Link>
      </div>
    </section>
  )
}
