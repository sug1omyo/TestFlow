import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ClipboardList,
  Eye,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  PlayCircle,
  RotateCcw,
  Save,
  Trash2,
  User,
  X,
} from 'lucide-react'
import gsap from 'gsap'
import { api } from './api'

const demoProjects = [
  {
    id: 1,
    name: 'Sales Management Website',
    description: 'Demo project for sales management website',
    status: 'Active',
    created_at: '2026-06-17T08:00:00',
  },
]

const demoTestCases = [
  {
    id: 1,
    test_case_code: 'TC-001',
    project_id: 1,
    module_name: 'Login',
    title: 'Verify failed login with an incorrect password',
    precondition: 'The user account already exists in the system',
    test_steps: 'Enter a valid username, enter an incorrect password, then click Login',
    expected_result: 'The system shows an incorrect password message',
    actual_result: 'No error message is displayed',
    priority: 'High',
    status: 'Fail',
    created_at: '2026-06-17T09:00:00',
  },
]

const demoBugs = [
  {
    id: 1,
    bug_code: 'BUG-001',
    project_id: 1,
    test_case_id: 1,
    title: 'Incorrect password message is not displayed',
    description: 'The login form does not respond when an incorrect password is entered',
    steps_to_reproduce: 'Open the login screen, enter an incorrect password, then click Login',
    expected_result: 'An incorrect password message is displayed',
    actual_result: 'No message is displayed by the form',
    severity: 'Major',
    priority: 'High',
    status: 'New',
    assigned_to: 'Developer',
    created_at: '2026-06-17T10:00:00',
  },
]

const emptyProject = { name: '', description: '', status: 'Active' }
const emptyTestCase = {
  test_case_code: '',
  project_id: '',
  module_name: '',
  title: '',
  precondition: '',
  test_steps: '',
  expected_result: '',
  actual_result: '',
  priority: 'Medium',
  status: 'Not Run',
}
const emptyBug = {
  bug_code: '',
  project_id: '',
  test_case_id: '',
  title: '',
  description: '',
  steps_to_reproduce: '',
  expected_result: '',
  actual_result: '',
  severity: 'Major',
  priority: 'Medium',
  status: 'New',
  assigned_to: '',
}

function App() {
  const [user, setUser] = useState(() => readSession())
  const [activePage, setActivePage] = useState('dashboard')
  const [projects, setProjects] = useState([])
  const [testCases, setTestCases] = useState([])
  const [bugs, setBugs] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [offline, setOffline] = useState(false)
  const [modal, setModal] = useState(null)
  const [highlightedRow, setHighlightedRow] = useState(null)

  async function loadData() {
    if (!user) return
    setLoading(true)
    try {
      const [summaryData, projectData, testCaseData, bugData] = await Promise.all([
        api.getDashboard(),
        api.listProjects(),
        api.listTestCases(),
        api.listBugs(),
      ])
      setSummary(summaryData)
      setProjects(projectData)
      setTestCases(testCaseData)
      setBugs(bugData)
      setOffline(false)
    } catch {
      setProjects(demoProjects)
      setTestCases(demoTestCases)
      setBugs(demoBugs)
      setSummary(buildSummary(demoProjects, demoTestCases, demoBugs))
      setOffline(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [user])

  async function handleLogin(payload) {
    try {
      const account = await api.login(payload)
      saveSession(account)
      setUser(account)
      setOffline(false)
    } catch {
      if (payload.username === 'admin' && payload.password === 'admin123') {
        const account = {
          id: 1,
          username: 'admin',
          full_name: 'System Admin',
          role: 'Admin',
          token: 'demo-token-local',
        }
        saveSession(account)
        setUser(account)
        setOffline(true)
        return
      }
      throw new Error('Invalid username or password')
    }
  }

  function handleLogout() {
    localStorage.removeItem('testflow_user')
    setUser(null)
  }

  async function saveRecord(type, payload, id) {
    const normalized = normalizePayload(type, payload)

    if (offline) {
      applyLocalSave(type, normalized, id)
      setModal(null)
      return
    }

    if (type === 'project') {
      id ? await api.updateProject(id, normalized) : await api.createProject(normalized)
    }
    if (type === 'testcase') {
      id ? await api.updateTestCase(id, normalized) : await api.createTestCase(normalized)
    }
    if (type === 'bug') {
      id ? await api.updateBug(id, normalized) : await api.createBug(normalized)
    }

    setModal(null)
    await loadData()
  }

  async function deleteRecord(type, id) {
    if (offline) {
      applyLocalDelete(type, id)
      return
    }

    if (type === 'project') await api.deleteProject(id)
    if (type === 'testcase') await api.deleteTestCase(id)
    if (type === 'bug') await api.deleteBug(id)
    await loadData()
  }

  async function updateRecord(type, item, changes) {
    const updatedItem = { ...item, ...changes }

    applyLocalUpdate(type, item.id, changes)
    markRowUpdated(type, item.id)

    if (offline) return

    if (type === 'testcase') await api.updateTestCase(item.id, normalizePayload(type, updatedItem))
    if (type === 'bug') await api.updateBug(item.id, normalizePayload(type, updatedItem))
    await loadData()
  }

  async function saveRunResult(item, payload) {
    await updateRecord('testcase', item, {
      actual_result: payload.actual_result,
      status: payload.status,
    })
    setModal(null)
  }

  async function createBugFromRun(item, payload) {
    const updatedTestCase = {
      ...item,
      actual_result: payload.actual_result,
      status: payload.status,
    }

    await updateRecord('testcase', item, {
      actual_result: payload.actual_result,
      status: payload.status,
    })
    setModal({
      type: 'bug',
      item: buildBugFromTestCase(updatedTestCase, bugs),
      fromRun: true,
    })
  }

  function applyLocalSave(type, payload, id) {
    const created_at = new Date().toISOString()
    const upsert = (items) =>
      id
        ? items.map((item) => (item.id === id ? { ...item, ...payload } : item))
        : [{ ...payload, id: Date.now(), created_at }, ...items]

    if (type === 'project') setProjects(upsert)
    if (type === 'testcase') setTestCases(upsert)
    if (type === 'bug') setBugs(upsert)
  }

  function applyLocalUpdate(type, id, changes) {
    const update = (items) => items.map((item) => (item.id === id ? { ...item, ...changes } : item))

    if (type === 'testcase') setTestCases(update)
    if (type === 'bug') setBugs(update)
  }

  function applyLocalDelete(type, id) {
    if (type === 'project') setProjects((items) => items.filter((item) => item.id !== id))
    if (type === 'testcase') setTestCases((items) => items.filter((item) => item.id !== id))
    if (type === 'bug') setBugs((items) => items.filter((item) => item.id !== id))
  }

  function markRowUpdated(type, id) {
    setHighlightedRow({ type, id, key: Date.now() })
  }

  const computedSummary = useMemo(() => buildSummary(projects, testCases, bugs), [projects, testCases, bugs])

  if (!user) {
    return <LoginPage onLogin={handleLogin} />
  }

  return (
    <div className="min-h-screen bg-surface text-ink">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-line bg-white lg:block">
        <div className="flex h-16 items-center border-b border-line px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded bg-primary text-sm font-bold text-white">TF</div>
          <div className="ml-3">
            <h1 className="text-lg font-semibold leading-5">TestFlow</h1>
            <p className="text-xs text-muted">Test case & bug report</p>
          </div>
        </div>
        <nav className="space-y-1 px-3 py-4">
          <NavButton icon={LayoutDashboard} label="Dashboard" active={activePage === 'dashboard'} onClick={() => setActivePage('dashboard')} />
          <NavButton icon={FolderKanban} label="Projects" active={activePage === 'projects'} onClick={() => setActivePage('projects')} />
          <NavButton icon={ClipboardList} label="Test Cases" active={activePage === 'testcases'} onClick={() => setActivePage('testcases')} />
          <NavButton icon={Bug} label="Bugs" active={activePage === 'bugs'} onClick={() => setActivePage('bugs')} />
        </nav>
      </aside>

      <main className="lg:pl-64">
        <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
          <div className="flex min-h-16 flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-8">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Test Case & Bug Report Management System</p>
              <h2 className="text-2xl font-semibold">{pageTitle(activePage)}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 items-center gap-2 rounded border border-line bg-white px-3 text-sm">
                <User className="h-4 w-4 text-muted" />
                <span>{user.full_name}</span>
                <Badge value={user.role} />
              </div>
              <button className="button-secondary" onClick={handleLogout} title="Logout">
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
          <div className="flex gap-1 overflow-x-auto border-t border-line px-4 py-2 lg:hidden">
            <MobileTab label="Dashboard" active={activePage === 'dashboard'} onClick={() => setActivePage('dashboard')} />
            <MobileTab label="Projects" active={activePage === 'projects'} onClick={() => setActivePage('projects')} />
            <MobileTab label="Test Cases" active={activePage === 'testcases'} onClick={() => setActivePage('testcases')} />
            <MobileTab label="Bugs" active={activePage === 'bugs'} onClick={() => setActivePage('bugs')} />
          </div>
        </header>

        {offline && (
          <div className="mx-4 mt-4 rounded border border-warning/30 bg-amber-50 px-4 py-3 text-sm text-warning lg:mx-8">
            The backend is not connected. Local demo data is being used.
          </div>
        )}

        <section className="px-4 py-6 lg:px-8">
          {loading ? (
            <div className="flex h-72 items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && <Dashboard summary={computedSummary} projects={projects} testCases={testCases} bugs={bugs} />}
              {activePage === 'projects' && (
                <ProjectsPage
                  projects={projects}
                  onAdd={() => setModal({ type: 'project' })}
                  onView={(item) => setModal({ type: 'project-detail', item })}
                  onEdit={(item) => setModal({ type: 'project', item })}
                  onDelete={deleteRecord}
                />
              )}
              {activePage === 'testcases' && (
                <TestCasesPage
                  projects={projects}
                  testCases={testCases}
                  onAdd={() => setModal({ type: 'testcase' })}
                  onView={(item) => setModal({ type: 'testcase-detail', item })}
                  onRun={(item) => setModal({ type: 'run-test', item })}
                  onEdit={(item) => setModal({ type: 'testcase', item })}
                  onDelete={deleteRecord}
                  onStatusChange={(item, status) => updateRecord('testcase', item, { status })}
                  highlightedRow={highlightedRow?.type === 'testcase' ? highlightedRow : null}
                />
              )}
              {activePage === 'bugs' && (
                <BugsPage
                  projects={projects}
                  testCases={testCases}
                  bugs={bugs}
                  onAdd={() => setModal({ type: 'bug' })}
                  onView={(item) => setModal({ type: 'bug-detail', item })}
                  onEdit={(item) => setModal({ type: 'bug', item })}
                  onDelete={deleteRecord}
                  onStatusChange={(item, status) => updateRecord('bug', item, { status })}
                  highlightedRow={highlightedRow?.type === 'bug' ? highlightedRow : null}
                />
              )}
            </>
          )}
        </section>
      </main>

      {modal?.type === 'project' && (
        <ProjectModal item={modal.item} onClose={() => setModal(null)} onSubmit={(payload) => saveRecord('project', payload, modal.item?.id)} />
      )}
      {modal?.type === 'testcase' && (
        <TestCaseModal
          item={modal.item}
          projects={projects}
          onClose={() => setModal(null)}
          onSubmit={(payload) => saveRecord('testcase', payload, modal.item?.id)}
        />
      )}
      {modal?.type === 'bug' && (
        <BugModal
          item={modal.item}
          projects={projects}
          testCases={testCases}
          onClose={() => setModal(null)}
          onSubmit={async (payload) => {
            await saveRecord('bug', payload, modal.item?.id)
            if (modal.fromRun) setActivePage('bugs')
          }}
        />
      )}
      {modal?.type === 'project-detail' && <ProjectDetailModal item={modal.item} onClose={() => setModal(null)} />}
      {modal?.type === 'testcase-detail' && (
        <TestCaseDetailModal item={modal.item} projects={projects} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'bug-detail' && (
        <BugDetailModal item={modal.item} projects={projects} testCases={testCases} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'run-test' && (
        <RunTestModal
          item={modal.item}
          onClose={() => setModal(null)}
          onSubmit={(payload) => saveRunResult(modal.item, payload)}
          onCreateBug={(payload) => createBugFromRun(modal.item, payload)}
        />
      )}
    </div>
  )
}

function LoginPage({ onLogin }) {
  const [form, setForm] = useState({ username: 'admin', password: 'admin123' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await onLogin(form)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <form className="w-full max-w-sm rounded border border-line bg-white p-6 shadow-soft" onSubmit={submit}>
        <div className="mb-6">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded bg-primary text-sm font-bold text-white">TF</div>
          <h1 className="text-2xl font-semibold">Login TestFlow</h1>
          <p className="mt-1 text-sm text-muted">Demo account: admin / admin123</p>
        </div>
        <Field label="Username" value={form.username} onChange={(value) => setForm({ ...form, username: value })} required />
        <div className="mt-4">
          <Field label="Password" type="password" value={form.password} onChange={(value) => setForm({ ...form, password: value })} required />
        </div>
        {error && <p className="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>}
        <button className="button-primary mt-6 w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <User className="h-4 w-4" />}
          <span>Login</span>
        </button>
      </form>
    </div>
  )
}

function Dashboard({ summary, projects, testCases, bugs }) {
  const dashboardRef = useRef(null)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion) return undefined

    const ctx = gsap.context(() => {
      gsap.from('[data-metric-card]', {
        opacity: 0,
        y: 10,
        duration: 0.25,
        stagger: 0.04,
        ease: 'power2.out',
      })
      gsap.from('[data-dashboard-list]', {
        opacity: 0,
        y: 8,
        duration: 0.25,
        stagger: 0.05,
        delay: 0.08,
        ease: 'power2.out',
      })
    }, dashboardRef)

    return () => ctx.revert()
  }, [reducedMotion])

  return (
    <div ref={dashboardRef} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <Metric icon={FolderKanban} label="Projects" value={summary.total_projects} tone="primary" />
        <Metric icon={ClipboardList} label="Test cases" value={summary.total_test_cases} tone="primary" />
        <Metric icon={CheckCircle2} label="Pass" value={summary.passed_test_cases} tone="success" />
        <Metric icon={AlertTriangle} label="Fail" value={summary.failed_test_cases} tone="danger" />
        <Metric icon={Bug} label="Open bugs" value={summary.open_bugs} tone="warning" />
        <Metric icon={CheckCircle2} label="Fixed bugs" value={summary.fixed_bugs} tone="success" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <PreviewList
          title="Recent Projects"
          rows={projects}
          empty="No projects yet"
          render={(item) => <RowTitle title={item.name} status={item.status} date={item.created_at} />}
        />
        <PreviewList
          title="Recent Test Cases"
          rows={testCases}
          empty="No test cases yet"
          render={(item) => (
            <RowTitle
              title={item.title}
              code={item.test_case_code}
              status={item.status}
              date={item.created_at}
            />
          )}
        />
        <PreviewList
          title="Recent Bugs"
          rows={bugs}
          empty="No bugs yet"
          render={(item) => (
            <RowTitle
              title={item.title}
              code={item.bug_code}
              status={item.status}
              date={item.created_at}
            />
          )}
        />
      </div>
    </div>
  )
}

function ProjectsPage({ projects, onAdd, onView, onEdit, onDelete }) {
  return (
    <CrudPage title="Projects" onAdd={onAdd} addLabel="Project">
      <Table
        headers={['Name', 'Description', 'Status', 'Created']}
        rows={projects}
        empty="No projects yet."
        render={(item) => [
          item.name,
          item.description || '-',
          <Badge value={item.status} />,
          formatDate(item.created_at),
        ]}
        actions={(item) => (
          <RowActions
            onView={() => onView(item)}
            onEdit={() => onEdit(item)}
            onDelete={() => onDelete('project', item.id)}
          />
        )}
      />
    </CrudPage>
  )
}

function TestCasesPage({ projects, testCases, onAdd, onView, onRun, onEdit, onDelete, onStatusChange, highlightedRow }) {
  const [filters, setFilters] = useState({ search: '', project: '', status: '', priority: '' })
  const filteredTestCases = useMemo(
    () =>
      testCases.filter((item) => {
        const search = filters.search.trim().toLowerCase()
        const matchesSearch =
          !search ||
          item.test_case_code?.toLowerCase().includes(search) ||
          item.title?.toLowerCase().includes(search)
        const matchesProject = !filters.project || Number(item.project_id) === Number(filters.project)
        const matchesStatus = !filters.status || item.status === filters.status
        const matchesPriority = !filters.priority || item.priority === filters.priority

        return matchesSearch && matchesProject && matchesStatus && matchesPriority
      }),
    [filters, testCases],
  )

  return (
    <CrudPage title="Test Cases" onAdd={onAdd} addLabel="Test Case">
      <FilterPanel
        searchValue={filters.search}
        searchPlaceholder="Search code or title"
        onSearchChange={(value) => setFilters((current) => ({ ...current, search: value }))}
        onClear={() => setFilters({ search: '', project: '', status: '', priority: '' })}
      >
        <ProjectFilter projects={projects} value={filters.project} onChange={(value) => setFilters((current) => ({ ...current, project: value }))} />
        <CompactFilterSelect
          label="Status"
          value={filters.status}
          options={['Not Run', 'Pass', 'Fail', 'Blocked']}
          onChange={(value) => setFilters((current) => ({ ...current, status: value }))}
        />
        <CompactFilterSelect
          label="Priority"
          value={filters.priority}
          options={['Low', 'Medium', 'High', 'Critical']}
          onChange={(value) => setFilters((current) => ({ ...current, priority: value }))}
        />
      </FilterPanel>
      <Table
        headers={['Code', 'Project', 'Module', 'Title', 'Priority', 'Status']}
        rows={filteredTestCases}
        empty="No test cases yet."
        render={(item) => [
          item.test_case_code,
          findProjectName(projects, item.project_id),
          item.module_name,
          item.title,
          <Badge value={item.priority} />,
          <QuickStatusSelect
            value={item.status}
            options={['Not Run', 'Pass', 'Fail', 'Blocked']}
            onChange={(status) => onStatusChange(item, status)}
          />,
        ]}
        actions={(item) => (
          <RowActions
            onView={() => onView(item)}
            onRun={() => onRun(item)}
            onEdit={() => onEdit(item)}
            onDelete={() => onDelete('testcase', item.id)}
          />
        )}
        highlightRowId={highlightedRow?.id}
        highlightKey={highlightedRow?.key}
      />
    </CrudPage>
  )
}

function BugsPage({ projects, testCases, bugs, onAdd, onView, onEdit, onDelete, onStatusChange, highlightedRow }) {
  const [filters, setFilters] = useState({ search: '', project: '', status: '', severity: '', priority: '' })
  const filteredBugs = useMemo(
    () =>
      bugs.filter((item) => {
        const search = filters.search.trim().toLowerCase()
        const matchesSearch =
          !search ||
          item.bug_code?.toLowerCase().includes(search) ||
          item.title?.toLowerCase().includes(search)
        const matchesProject = !filters.project || Number(item.project_id) === Number(filters.project)
        const matchesStatus = !filters.status || item.status === filters.status
        const matchesSeverity = !filters.severity || item.severity === filters.severity
        const matchesPriority = !filters.priority || item.priority === filters.priority

        return matchesSearch && matchesProject && matchesStatus && matchesSeverity && matchesPriority
      }),
    [bugs, filters],
  )

  return (
    <CrudPage title="Bugs" onAdd={onAdd} addLabel="Bug">
      <FilterPanel
        searchValue={filters.search}
        searchPlaceholder="Search bug code or title"
        onSearchChange={(value) => setFilters((current) => ({ ...current, search: value }))}
        onClear={() => setFilters({ search: '', project: '', status: '', severity: '', priority: '' })}
        columns="four"
      >
        <ProjectFilter projects={projects} value={filters.project} onChange={(value) => setFilters((current) => ({ ...current, project: value }))} />
        <CompactFilterSelect
          label="Status"
          value={filters.status}
          options={['New', 'In Progress', 'Fixed', 'Closed', 'Rejected']}
          onChange={(value) => setFilters((current) => ({ ...current, status: value }))}
        />
        <CompactFilterSelect
          label="Severity"
          value={filters.severity}
          options={['Minor', 'Major', 'Critical', 'Blocker']}
          onChange={(value) => setFilters((current) => ({ ...current, severity: value }))}
        />
        <CompactFilterSelect
          label="Priority"
          value={filters.priority}
          options={['Low', 'Medium', 'High', 'Critical']}
          onChange={(value) => setFilters((current) => ({ ...current, priority: value }))}
        />
      </FilterPanel>
      <Table
        headers={['Code', 'Project', 'Test Case', 'Title', 'Severity', 'Priority', 'Status']}
        rows={filteredBugs}
        empty="No bugs yet."
        render={(item) => [
          item.bug_code,
          findProjectName(projects, item.project_id),
          findTestCaseCode(testCases, item.test_case_id),
          item.title,
          <Badge value={item.severity} />,
          <Badge value={item.priority} />,
          <QuickStatusSelect
            value={item.status}
            options={['New', 'In Progress', 'Fixed', 'Closed', 'Rejected']}
            onChange={(status) => onStatusChange(item, status)}
          />,
        ]}
        actions={(item) => (
          <RowActions
            onView={() => onView(item)}
            onEdit={() => onEdit(item)}
            onDelete={() => onDelete('bug', item.id)}
          />
        )}
        highlightRowId={highlightedRow?.id}
        highlightKey={highlightedRow?.key}
      />
    </CrudPage>
  )
}

function ProjectModal({ item, onClose, onSubmit }) {
  const [form, setForm] = useState(item || emptyProject)
  return (
    <Modal title={item ? 'Edit Project' : 'Create Project'} onClose={onClose} onSubmit={() => onSubmit(form)}>
      <Field label="Name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} required />
      <TextArea label="Description" value={form.description || ''} onChange={(value) => setForm({ ...form, description: value })} />
      <Select label="Status" value={form.status} options={['Active', 'Inactive', 'Done']} onChange={(value) => setForm({ ...form, status: value })} />
    </Modal>
  )
}

function TestCaseModal({ item, projects, onClose, onSubmit }) {
  const [form, setForm] = useState(item || { ...emptyTestCase, project_id: projects[0]?.id || '' })
  return (
    <Modal title={item ? 'Edit Test Case' : 'Create Test Case'} onClose={onClose} onSubmit={() => onSubmit(form)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Code" value={form.test_case_code} onChange={(value) => setForm({ ...form, test_case_code: value })} required />
        <ProjectSelect projects={projects} value={form.project_id} onChange={(value) => setForm({ ...form, project_id: value })} />
        <Field label="Module" value={form.module_name} onChange={(value) => setForm({ ...form, module_name: value })} required />
      </div>
      <Field label="Title" value={form.title} onChange={(value) => setForm({ ...form, title: value })} required />
      <TextArea label="Precondition" value={form.precondition || ''} onChange={(value) => setForm({ ...form, precondition: value })} />
      <TextArea label="Test steps" value={form.test_steps} onChange={(value) => setForm({ ...form, test_steps: value })} required />
      <TextArea label="Expected result" value={form.expected_result} onChange={(value) => setForm({ ...form, expected_result: value })} required />
      <TextArea label="Actual result" value={form.actual_result || ''} onChange={(value) => setForm({ ...form, actual_result: value })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Priority" value={form.priority} options={['Low', 'Medium', 'High', 'Critical']} onChange={(value) => setForm({ ...form, priority: value })} />
        <Select label="Status" value={form.status} options={['Not Run', 'Pass', 'Fail', 'Blocked']} onChange={(value) => setForm({ ...form, status: value })} />
      </div>
    </Modal>
  )
}

function BugModal({ item, projects, testCases, onClose, onSubmit }) {
  const isEditing = Boolean(item?.id)
  const [form, setForm] = useState(item || { ...emptyBug, project_id: projects[0]?.id || '', test_case_id: testCases[0]?.id || '' })
  return (
    <Modal title={isEditing ? 'Edit Bug' : 'Create Bug'} onClose={onClose} onSubmit={() => onSubmit(form)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Code" value={form.bug_code} onChange={(value) => setForm({ ...form, bug_code: value })} required />
        <ProjectSelect projects={projects} value={form.project_id} onChange={(value) => setForm({ ...form, project_id: value })} />
        <label className="block">
          <span className="field-label">Test case</span>
          <select className="field-input" value={form.test_case_id || ''} onChange={(event) => setForm({ ...form, test_case_id: event.target.value })}>
            <option value="">No link</option>
            {testCases.map((testCase) => (
              <option key={testCase.id} value={testCase.id}>{testCase.test_case_code}</option>
            ))}
          </select>
        </label>
      </div>
      <Field label="Title" value={form.title} onChange={(value) => setForm({ ...form, title: value })} required />
      <TextArea label="Description" value={form.description || ''} onChange={(value) => setForm({ ...form, description: value })} />
      <TextArea label="Steps to reproduce" value={form.steps_to_reproduce} onChange={(value) => setForm({ ...form, steps_to_reproduce: value })} required />
      <TextArea label="Expected result" value={form.expected_result} onChange={(value) => setForm({ ...form, expected_result: value })} required />
      <TextArea label="Actual result" value={form.actual_result} onChange={(value) => setForm({ ...form, actual_result: value })} required />
      <div className="grid gap-4 sm:grid-cols-4">
        <Select label="Severity" value={form.severity} options={['Minor', 'Major', 'Critical', 'Blocker']} onChange={(value) => setForm({ ...form, severity: value })} />
        <Select label="Priority" value={form.priority} options={['Low', 'Medium', 'High', 'Critical']} onChange={(value) => setForm({ ...form, priority: value })} />
        <Select label="Status" value={form.status} options={['New', 'In Progress', 'Fixed', 'Closed', 'Rejected']} onChange={(value) => setForm({ ...form, status: value })} />
        <Field label="Assigned to" value={form.assigned_to || ''} onChange={(value) => setForm({ ...form, assigned_to: value })} />
      </div>
    </Modal>
  )
}

function ProjectDetailModal({ item, onClose }) {
  return (
    <Modal title="Project Detail" onClose={onClose}>
      <DetailGrid>
        <DetailItem label="Name" value={item.name} />
        <DetailItem label="Status" value={<Badge value={item.status} />} />
        <DetailItem label="Created date" value={formatDate(item.created_at)} />
        <DetailItem label="Description" value={item.description || '-'} wide />
      </DetailGrid>
    </Modal>
  )
}

function TestCaseDetailModal({ item, projects, onClose }) {
  return (
    <Modal title="Test Case Detail" onClose={onClose}>
      <DetailGrid>
        <DetailItem label="Code" value={item.test_case_code} />
        <DetailItem label="Project" value={findProjectName(projects, item.project_id)} />
        <DetailItem label="Module" value={item.module_name} />
        <DetailItem label="Priority" value={<Badge value={item.priority} />} />
        <DetailItem label="Status" value={<Badge value={item.status} />} />
        <DetailItem label="Created date" value={formatDate(item.created_at)} />
        <DetailItem label="Title" value={item.title} wide />
        <DetailItem label="Precondition" value={item.precondition || '-'} wide />
        <DetailItem label="Test steps" value={item.test_steps} wide />
        <DetailItem label="Expected result" value={item.expected_result} wide />
        <DetailItem label="Actual result" value={item.actual_result || '-'} wide />
      </DetailGrid>
    </Modal>
  )
}

function BugDetailModal({ item, projects, testCases, onClose }) {
  return (
    <Modal title="Bug Detail" onClose={onClose}>
      <DetailGrid>
        <DetailItem label="Code" value={item.bug_code} />
        <DetailItem label="Project" value={findProjectName(projects, item.project_id)} />
        <DetailItem label="Linked test case" value={findTestCaseCode(testCases, item.test_case_id)} />
        <DetailItem label="Severity" value={<Badge value={item.severity} />} />
        <DetailItem label="Priority" value={<Badge value={item.priority} />} />
        <DetailItem label="Status" value={<Badge value={item.status} />} />
        <DetailItem label="Assigned to" value={item.assigned_to || '-'} />
        <DetailItem label="Created date" value={formatDate(item.created_at)} />
        <DetailItem label="Title" value={item.title} wide />
        <DetailItem label="Description" value={item.description || '-'} wide />
        <DetailItem label="Steps to reproduce" value={item.steps_to_reproduce} wide />
        <DetailItem label="Expected result" value={item.expected_result} wide />
        <DetailItem label="Actual result" value={item.actual_result} wide />
      </DetailGrid>
    </Modal>
  )
}

function RunTestModal({ item, onClose, onSubmit, onCreateBug }) {
  const [form, setForm] = useState({
    actual_result: item.actual_result || '',
    status: ['Pass', 'Fail', 'Blocked'].includes(item.status) ? item.status : 'Pass',
  })

  return (
    <Modal title="Run Test Case" onClose={onClose} onSubmit={() => onSubmit(form)} submitLabel="Save Result" submitIcon={CheckCircle2}>
      <div className="rounded border border-line bg-slate-50 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{item.test_case_code}</p>
        <h3 className="mt-1 font-semibold">{item.title}</h3>
      </div>
      <DetailItem label="Expected result" value={item.expected_result} wide />
      <TextArea
        label="Actual result"
        value={form.actual_result}
        onChange={(value) => setForm({ ...form, actual_result: value })}
        required
      />
      <Select
        label="Final status"
        value={form.status}
        options={['Pass', 'Fail', 'Blocked']}
        onChange={(value) => setForm({ ...form, status: value })}
      />
      {form.status === 'Fail' && (
        <div className="rounded border border-red-100 bg-red-50 px-4 py-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-danger">Failed test case</p>
              <p className="text-sm text-muted">Create a linked bug with the expected and actual results already filled in.</p>
            </div>
            <button className="button-primary shrink-0" type="button" onClick={() => onCreateBug(form)}>
              <Bug className="h-4 w-4" />
              <span>Create Bug from this Test Case</span>
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function CrudPage({ title, addLabel, onAdd, children }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">{title}</h3>
        <button className="button-primary" onClick={onAdd}>
          <Plus className="h-4 w-4" />
          <span>{addLabel}</span>
        </button>
      </div>
      {children}
    </div>
  )
}

function FilterPanel({ searchValue, searchPlaceholder, onSearchChange, onClear, children, columns = 'three' }) {
  const columnClass =
    columns === 'four'
      ? 'xl:grid-cols-[minmax(180px,1.5fr)_repeat(4,minmax(130px,1fr))_auto]'
      : 'xl:grid-cols-[minmax(180px,1.5fr)_repeat(3,minmax(130px,1fr))_auto]'

  return (
    <div className="rounded border border-line bg-white p-3 shadow-soft">
      <div className={`grid gap-3 md:grid-cols-2 ${columnClass}`}>
        <label className="block">
          <span className="field-label">Search</span>
          <input
            className="field-input"
            value={searchValue}
            placeholder={searchPlaceholder}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </label>
        {children}
        <div className="flex items-end">
          <button className="button-secondary h-10 w-full px-3 md:w-auto" type="button" onClick={onClear}>
            <RotateCcw className="h-4 w-4" />
            <span>Clear filters</span>
          </button>
        </div>
      </div>
    </div>
  )
}

function ProjectFilter({ projects, value, onChange }) {
  return (
    <label className="block">
      <span className="field-label">Project</span>
      <select className="field-input" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">All projects</option>
        {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
      </select>
    </label>
  )
}

function CompactFilterSelect({ label, value, options, onChange }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <select className="field-input" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">All {label.toLowerCase()}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  )
}

function QuickStatusSelect({ value, options, onChange }) {
  return (
    <select
      className={`status-select ${badgeToneClass(value)}`}
      value={value}
      aria-label="Quick status update"
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  )
}

function RowActions({ onView, onRun, onEdit, onDelete }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button className="button-secondary h-9 px-3" type="button" onClick={onView}>
        <Eye className="h-4 w-4" />
        <span>View</span>
      </button>
      {onRun && (
        <button className="button-primary h-9 px-3" type="button" onClick={onRun}>
          <PlayCircle className="h-4 w-4" />
          <span>Run</span>
        </button>
      )}
      <button className="button-secondary h-9 px-3" type="button" onClick={onEdit}>
        <Pencil className="h-4 w-4" />
        <span>Edit</span>
      </button>
      <span className="h-8 border-l border-line pl-2">
        <button className="icon-button-danger" type="button" onClick={onDelete} title="Delete">
          <Trash2 className="h-4 w-4" />
        </button>
      </span>
    </div>
  )
}

function DetailGrid({ children }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
}

function DetailItem({ label, value, wide = false }) {
  return (
    <div className={wide ? 'sm:col-span-2 lg:col-span-3' : ''}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <div className="mt-1 whitespace-pre-wrap text-sm text-ink">{value || '-'}</div>
    </div>
  )
}

function Table({ headers, rows, empty, render, actions, highlightRowId, highlightKey }) {
  const tableRef = useRef(null)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion) return undefined

    const ctx = gsap.context(() => {
      gsap.from('[data-table-row]', {
        opacity: 0,
        y: 6,
        duration: 0.18,
        stagger: 0.025,
        ease: 'power2.out',
      })
    }, tableRef)

    return () => ctx.revert()
  }, [rows.length, reducedMotion])

  useEffect(() => {
    if (reducedMotion || !highlightRowId) return undefined

    const row = tableRef.current?.querySelector(`[data-row-id="${highlightRowId}"]`)
    if (!row) return undefined

    gsap.fromTo(
      row,
      { backgroundColor: '#ecfdf5' },
      { backgroundColor: 'rgba(255,255,255,0)', duration: 0.7, ease: 'power2.out' },
    )

    return undefined
  }, [highlightRowId, highlightKey, reducedMotion])

  return (
    <div ref={tableRef} className="overflow-hidden rounded border border-line bg-white shadow-soft">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-line text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-muted">
            <tr>
              {headers.map((header) => <th key={header} className="px-4 py-3">{header}</th>)}
              <th className="w-56 px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.id} data-row-id={row.id} data-table-row className="align-top hover:bg-slate-50">
                {render(row).map((cell, index) => <td key={index} className="px-4 py-4">{cell}</td>)}
                <td className="px-4 py-4">
                  {actions(row)}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td className="px-4 py-12 text-center text-muted" colSpan={headers.length + 1}>{empty}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Modal({ title, children, onClose, onSubmit, submitLabel = 'Save', submitIcon: SubmitIcon = Save }) {
  const overlayRef = useRef(null)
  const panelRef = useRef(null)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion) return undefined

    const ctx = gsap.context(() => {
      gsap.fromTo(overlayRef.current, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: 'power2.out' })
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, scale: 0.98, y: 8 },
        { opacity: 1, scale: 1, y: 0, duration: 0.2, ease: 'power2.out' },
      )
    }, overlayRef)

    return () => ctx.revert()
  }, [reducedMotion])

  return (
    <div ref={overlayRef} className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/40 p-4">
      <form
        ref={panelRef}
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded border border-line bg-white shadow-xl"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit?.()
        }}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-line bg-white px-5 py-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button className="icon-button" type="button" onClick={onClose} title="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 px-5 py-5">{children}</div>
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-white px-5 py-4">
          <button className="button-secondary" type="button" onClick={onClose}>{onSubmit ? 'Cancel' : 'Close'}</button>
          {onSubmit && (
            <button className="button-primary" type="submit">
              <SubmitIcon className="h-4 w-4" />
              <span>{submitLabel}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

function Field({ label, value, onChange, required = false, type = 'text' }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <input className="field-input" type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} />
    </label>
  )
}

function TextArea({ label, value, onChange, required = false }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <textarea className="field-input min-h-24 resize-y py-2" value={value} onChange={(event) => onChange(event.target.value)} required={required} />
    </label>
  )
}

function Select({ label, value, options, onChange }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <select className="field-input" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  )
}

function ProjectSelect({ projects, value, onChange }) {
  return (
    <label className="block">
      <span className="field-label">Project</span>
      <select className="field-input" value={value} onChange={(event) => onChange(event.target.value)} required>
        <option value="">Select project</option>
        {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
      </select>
    </label>
  )
}

function NavButton({ icon: Icon, label, active, onClick }) {
  return (
    <button className={`nav-button ${active ? 'nav-button-active' : ''}`} onClick={onClick}>
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </button>
  )
}

function MobileTab({ label, active, onClick }) {
  return (
    <button className={`h-9 shrink-0 rounded px-3 text-sm font-medium ${active ? 'bg-primary text-white' : 'text-muted'}`} onClick={onClick}>
      {label}
    </button>
  )
}

function Metric({ icon: Icon, label, value, tone }) {
  return (
    <div data-metric-card className="rounded border border-line bg-white p-4 shadow-soft">
      <div className={`metric-icon tone-${tone}`}>
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-4 text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold">{value}</p>
    </div>
  )
}

function PreviewList({ title, rows, empty, render }) {
  return (
    <section data-dashboard-list className="rounded border border-line bg-white shadow-soft">
      <div className="border-b border-line px-5 py-4">
        <h3 className="font-semibold">{title}</h3>
      </div>
      <div className="divide-y divide-line">
        {rows.slice(0, 5).map((item) => <div key={item.id} className="px-5 py-4">{render(item)}</div>)}
        {!rows.length && <div className="px-5 py-10 text-center text-sm text-muted">{empty}</div>}
      </div>
    </section>
  )
}

function RowTitle({ title, code, status, date }) {
  return (
    <div>
      <p className="font-medium">{title}</p>
      <div className={`mt-2 grid items-center gap-3 text-sm text-muted ${code ? 'grid-cols-[minmax(0,1fr)_auto_auto]' : 'grid-cols-[minmax(0,1fr)_auto]'}`}>
        {code ? <span className="min-w-0 truncate">{code}</span> : <div><Badge value={status} /></div>}
        {code && <Badge value={status} />}
        <time className="shrink-0 text-right" dateTime={date || undefined}>{formatDate(date)}</time>
      </div>
    </div>
  )
}

function Badge({ value }) {
  return <span className={`badge ${badgeToneClass(value)}`}>{value || '-'}</span>
}

function badgeToneClass(value) {
  return {
    Admin: 'badge-danger',
    Tester: 'badge-primary',
    Developer: 'badge-success',
    Active: 'badge-success',
    Inactive: 'badge-muted',
    Done: 'badge-primary',
    Pass: 'badge-success',
    Fail: 'badge-danger',
    Blocked: 'badge-warning',
    'Not Run': 'badge-muted',
    New: 'badge-primary',
    'In Progress': 'badge-warning',
    Fixed: 'badge-purple',
    Closed: 'badge-success',
    Rejected: 'badge-danger',
    Low: 'badge-success',
    Medium: 'badge-primary',
    High: 'badge-warning',
    Critical: 'badge-danger',
    Minor: 'badge-muted',
    Major: 'badge-warning',
    Blocker: 'badge-danger',
  }[value] || 'badge-muted'
}

function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updatePreference = () => setReducedMotion(mediaQuery.matches)

    updatePreference()
    mediaQuery.addEventListener('change', updatePreference)

    return () => mediaQuery.removeEventListener('change', updatePreference)
  }, [])

  return reducedMotion
}

function buildBugFromTestCase(testCase, bugs) {
  return {
    ...emptyBug,
    bug_code: nextBugCode(bugs),
    project_id: testCase.project_id,
    test_case_id: testCase.id,
    title: `Failed: ${testCase.title}`,
    description: `Created from failed test case ${testCase.test_case_code}.`,
    steps_to_reproduce: testCase.test_steps,
    expected_result: testCase.expected_result,
    actual_result: testCase.actual_result || '',
    priority: testCase.priority,
    severity: 'Major',
    status: 'New',
  }
}

function nextBugCode(bugs) {
  const highest = bugs.reduce((max, bug) => {
    const match = bug.bug_code?.match(/BUG-(\d+)/i)
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)

  return `BUG-${String(highest + 1).padStart(3, '0')}`
}

function normalizePayload(type, payload) {
  if (type === 'project') return payload
  if (type === 'testcase') return { ...payload, project_id: Number(payload.project_id) }
  return {
    ...payload,
    project_id: Number(payload.project_id),
    test_case_id: payload.test_case_id ? Number(payload.test_case_id) : null,
    assigned_to: payload.assigned_to || null,
  }
}

function buildSummary(projects, testCases, bugs) {
  return {
    total_projects: projects.length,
    total_test_cases: testCases.length,
    passed_test_cases: testCases.filter((item) => item.status === 'Pass').length,
    failed_test_cases: testCases.filter((item) => item.status === 'Fail').length,
    open_bugs: bugs.filter((item) => ['New', 'In Progress'].includes(item.status)).length,
    fixed_bugs: bugs.filter((item) => item.status === 'Fixed').length,
  }
}

function findProjectName(projects, id) {
  return projects.find((project) => Number(project.id) === Number(id))?.name || '-'
}

function findTestCaseCode(testCases, id) {
  return testCases.find((testCase) => Number(testCase.id) === Number(id))?.test_case_code || '-'
}

function formatDate(value) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

function pageTitle(page) {
  return {
    dashboard: 'Dashboard',
    projects: 'Projects',
    testcases: 'Test Cases',
    bugs: 'Bug Reports',
  }[page]
}

function readSession() {
  try {
    return JSON.parse(localStorage.getItem('testflow_user'))
  } catch {
    return null
  }
}

function saveSession(account) {
  localStorage.setItem('testflow_user', JSON.stringify(account))
}

export default App
