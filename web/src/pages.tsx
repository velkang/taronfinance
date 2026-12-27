import { useState, type ReactNode } from 'react'
import type { LiveData } from './useLiveData'
import type { WalletState } from './useWallet'
import { Link } from './router'
import { BorrowWidget } from './components/BorrowWidget'
import { D8Overview } from './components/D8Overview'
import { HomePage } from './components/HomePage'
import { HowItWorks } from './components/HowItWorks'
import { PageHeader } from './components/PageHeader'
import { Panel1Baseline } from './components/Panel1Baseline'
import { Panel2UpgradeLock } from './components/Panel2UpgradeLock'
import { Panel3LiveDepth } from './components/Panel3LiveDepth'
import { Panel4SyntheticSpike } from './components/Panel4SyntheticSpike'
import { SafetySummary } from './components/SafetySummary'
import { Stamp } from './components/ui'

interface PageProps {
  live: LiveData
  wallet: WalletState
}

function Skeleton() {
  return (
    <div
      className="skeleton-stack"
      aria-busy="true"
      aria-label="Loading live testnet data"
    >
      <div className="skeleton" style={{ width: '40%' }} />
      <div className="skeleton tall" />
      <div className="skeleton tall" />
    </div>
  )
}

/** Renders children once /api/status has arrived; skeleton while loading, nothing on hard error. */
function WithStatus({
  live,
  children,
}: {
  live: LiveData
  children: (s: NonNullable<LiveData['status']>) => ReactNode
}) {
  if (live.status) return <>{children(live.status)}</>
  return live.loading ? <Skeleton /> : null
}

type ViewMode = 'user' | 'curator'

function SummaryBlock({
  live,
  viewMode,
  setViewMode,
}: {
  live: LiveData
  viewMode: ViewMode
  setViewMode: (m: ViewMode) => void
}) {
  return (
    <SafetySummary
      status={live.status}
      orderbook={live.orderbook}
      viewMode={viewMode}
      onChangeView={setViewMode}
      refreshing={live.refreshing}
      lastUpdated={live.lastUpdated}
      onRefresh={live.refresh}
    />
  )
}

function SafetyPage({ live }: PageProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('user')
  return (
    <>
      <PageHeader
        crumb="SAFETY"
        title="Safety check"
        lead="Live pre-deposit verdicts from Stellar Testnet RPC and Horizon. No wallet required."
        badge={<Stamp tone="pass">Gate 1 + Gate 2 live</Stamp>}
      />
      <SummaryBlock live={live} viewMode={viewMode} setViewMode={setViewMode} />
      <WithStatus live={live}>
        {(s) => (
          <Panel1Baseline
            status={s}
            scenarios={live.scenarios}
            expanded={viewMode === 'curator'}
          />
        )}
      </WithStatus>
    </>
  )
}

function ProofsPage({ live }: PageProps) {
  return (
    <>
      <PageHeader
        crumb="PROOFS"
        title="Onchain proofs"
        lead="Recorded testnet transactions link to stellar.expert: negative-transfer lockouts, auth-order traps and a healthy keeper quorum. The price-spike replay comes from contract tests, not a testnet transaction."
        badge={<Stamp tone="info">stellar.expert links</Stamp>}
      />
      <WithStatus live={live}>
        {(s) => (
          <div className="stack">
            <Panel2UpgradeLock status={s} scenarios={live.scenarios} />
            <Panel4SyntheticSpike status={s} scenarios={live.scenarios} />
          </div>
        )}
      </WithStatus>
    </>
  )
}

function DepthPage({ live }: PageProps) {
  return (
    <>
      <PageHeader
        crumb="LIVE PRICES"
        title="Live prices"
        lead="The live prices and buyers on Stellar's test network. A price only counts if enough people are really buying near it."
        badge={<Stamp tone="warn">Off-chain keeper input</Stamp>}
      />
      <WithStatus live={live}>
        {(s) => <Panel3LiveDepth status={s} orderbook={live.orderbook} />}
      </WithStatus>
    </>
  )
}

function IntegratePage({ live, wallet }: PageProps) {
  return (
    <>
      <PageHeader
        crumb="TRY IT"
        title="Try a test loan"
        lead="Pick a token and see whether TaronFi would allow the loan. It's free, uses no real money, and you don't need a wallet."
        badge={<Stamp tone="warn">TESTNET ONLY</Stamp>}
      />
      <WithStatus live={live}>
        {(s) => (
          <BorrowWidget
            status={s}
            walletAddress={wallet.address}
            networkCheck={wallet.networkCheck}
          />
        )}
      </WithStatus>
    </>
  )
}

function DevelopersPage({ live }: PageProps) {
  return (
    <>
      <PageHeader
        crumb="DEVELOPERS"
        title="For developers"
        lead="TaronGuard is an atomic Soroban guard for Stellar lending pools. Contracts, error codes, proofs and integration code are all here."
        badge={<Stamp tone="warn">TESTNET ONLY</Stamp>}
      />
      <div className="intro-actions">
        <Link to="/safety" className="btn btn-primary">
          Full safety results
        </Link>
        <Link to="/proofs" className="btn btn-ghost">
          Onchain proofs
        </Link>
        <Link to="/integrate" className="btn btn-ghost">
          Integration code
        </Link>
        <a
          href="https://github.com/velkang/taronfinance"
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost"
        >
          GitHub
        </a>
      </div>
      <D8Overview status={live.status} orderbook={live.orderbook} />
      <HowItWorks />
    </>
  )
}

function NotFound({ path }: { path: string }) {
  return (
    <div className="not-found">
      <PageHeader
        crumb="404"
        title="Page not found"
        lead={
          <>
            No route matches <code>{path}</code>.
          </>
        }
      />
      <Link to="/" className="btn btn-primary">
        Back to home
      </Link>
    </div>
  )
}

const PAGES: Record<string, (p: PageProps) => ReactNode> = {
  '/': HomePage,
  '/safety': SafetyPage,
  '/proofs': ProofsPage,
  '/market-depth': DepthPage,
  '/integrate': IntegratePage,
  '/developers': DevelopersPage,
}

export function renderPage(path: string, props: PageProps): ReactNode {
  const Page = PAGES[path]
  return Page ? <Page {...props} /> : <NotFound path={path} />
}
