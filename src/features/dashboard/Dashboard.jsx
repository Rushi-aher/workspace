import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  Ticket,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  Plus,
  ArrowRight,
  RefreshCw,
  LoaderCircle,
  AlertCircle,
} from 'lucide-react'

import { supabase } from '../../lib/supabaseClient'

/* ------------------------------------------------------------------
 * ROUTES
 * Change these in one place when the Projects page is added.
 * ------------------------------------------------------------------ */
const ROUTES = {
  projects: '/projects',
  tickets: '/tickets',
  teams: '/teams',
}

/*
 * URL FILTERS READ BY Tickets.jsx
 *
 *   /tickets?status=Completed        one status
 *   /tickets?status=open             To Do + In Progress + In Review
 *   /tickets?due=overdue             open tickets past their due date
 *   /tickets?due=week                open tickets due in the next 7 days
 *   /tickets?assigned_to=<userId>    one member (or "unassigned")
 *   /tickets?priority=High           one priority
 *   /tickets?task_type=Backend       one task type
 *   /tickets?project=<projectId>     open this project first
 *
 * Params can be combined, e.g. ?status=open&priority=High
 */

/* ------------------------------------------------------------------
 * CONSTANTS (same values as Tickets.jsx)
 * ------------------------------------------------------------------ */
const STATUSES = [
  'To Do',
  'In Progress',
  'In Review',
  'Completed',
  'Cancelled',
]

const PRIORITIES = ['High', 'Medium', 'Low']
const TASK_TYPES = ['Frontend', 'Backend']

const CLOSED_STATUSES = ['Completed', 'Cancelled']

const STATUS_BAR = {
  'To Do': 'bg-orange-500',
  'In Progress': 'bg-blue-500',
  'In Review': 'bg-purple-500',
  Completed: 'bg-green-500',
  Cancelled: 'bg-red-500',
}

const PRIORITY_BAR = {
  High: 'bg-red-500',
  Medium: 'bg-amber-500',
  Low: 'bg-green-500',
}

const TYPE_BAR = {
  Frontend: 'bg-blue-500',
  Backend: 'bg-purple-500',
}

const TONES = {
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  purple:
    'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  green:
    'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  amber:
    'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  slate:
    'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

const CARD =
  'overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900'

const CARD_HEADER =
  'flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/70'

const FOCUS =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500'

const ROW_HOVER =
  'transition hover:bg-slate-50 dark:hover:bg-slate-800/50'

/* ------------------------------------------------------------------
 * HELPERS
 * ------------------------------------------------------------------ */
function startOfToday() {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

// Date-only strings (YYYY-MM-DD) are parsed as local time, not UTC
function parseDate(value) {
  if (!value) return null

  const date =
    typeof value === 'string' && value.length === 10
      ? new Date(`${value}T00:00:00`)
      : new Date(value)

  return Number.isNaN(date.getTime()) ? null : date
}

function formatDate(value) {
  const date = parseDate(value)

  if (!date) return '—'

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function daysFromToday(value) {
  const date = parseDate(value)

  if (!date) return null

  return Math.round((date - startOfToday()) / 86400000)
}

function getTaskType(ticket) {
  const type =
    ticket.task_type || ticket.type || ticket.taskType || 'Frontend'

  return String(type).toLowerCase() === 'backend'
    ? 'Backend'
    : 'Frontend'
}

function percent(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : 0
}

function priorityStyle(priority) {
  if (priority === 'High') {
    return 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
  }

  if (priority === 'Low') {
    return 'border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-300'
  }

  return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
}

function statusStyle(status) {
  if (status === 'Completed') {
    return 'border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-300'
  }

  if (status === 'In Progress') {
    return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300'
  }

  if (status === 'In Review') {
    return 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900 dark:bg-purple-950/40 dark:text-purple-300'
  }

  if (status === 'Cancelled') {
    return 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
  }

  return 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-300'
}

/* ------------------------------------------------------------------
 * SMALL REUSABLE COMPONENTS
 * ------------------------------------------------------------------ */
function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'blue',
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`View ${label.toLowerCase()}`}
      className={`group flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-700 ${FOCUS}`}
    >
      <div
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition group-hover:scale-105 ${TONES[tone]}`}
      >
        <Icon className="h-6 w-6" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-800 dark:text-white">
            {value}
          </span>

          <span className="truncate text-sm font-medium text-slate-600 dark:text-slate-300">
            {label}
          </span>
        </div>

        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      </div>

      <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-slate-600 dark:group-hover:text-blue-400" />
    </button>
  )
}

function SectionHeader({ title, subtitle, action }) {
  return (
    <div className={CARD_HEADER}>
      <div>
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white">
          {title}
        </h2>

        {subtitle && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        )}
      </div>

      {action}
    </div>
  )
}

function MiniBar({ label, count, total, barClass, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`View ${count} ${label.toLowerCase()} open tickets`}
      className={`group w-full rounded-lg px-2 py-1.5 text-left ${ROW_HOVER} ${FOCUS}`}
    >
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700 transition group-hover:text-blue-600 dark:text-slate-200 dark:group-hover:text-blue-400">
          {label}
        </span>

        <span className="text-slate-500 dark:text-slate-400">
          {count}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all group-hover:opacity-80 ${barClass}`}
          style={{ width: `${percent(count, total)}%` }}
        />
      </div>
    </button>
  )
}

function Avatar({ name, size = 'h-8 w-8' }) {
  return (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300`}
    >
      {(name || '?').charAt(0).toUpperCase()}
    </span>
  )
}

function EmptyRow({ icon: Icon, text }) {
  return (
    <div className="px-5 py-10 text-center">
      <Icon className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />

      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        {text}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------
 * DASHBOARD
 * ------------------------------------------------------------------ */
function Dashboard() {
  const navigate = useNavigate()

  const [workspace, setWorkspace] = useState(null)
  const [user, setUser] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [noWorkspace, setNoWorkspace] = useState(false)

  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])
  const [tickets, setTickets] = useState([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const reloadTimer = useRef(null)

  /*
   * NAVIGATION
   * goToTickets({ status: 'Completed' }) -> /tickets?status=Completed
   */
  function goToTickets(params = {}) {
    const query = new URLSearchParams(params).toString()

    navigate(query ? `${ROUTES.tickets}?${query}` : ROUTES.tickets)
  }

  /*
   * LOAD EVERYTHING
   * silent = true is used by realtime updates (no spinner).
   */
  async function loadDashboard({ refresh = false, silent = false } = {}) {
    if (!silent) {
      if (refresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
    }

    setError('')

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser()

      if (userError) throw userError

      const authUser = userData.user

      if (!authUser) {
        throw new Error('Your session has expired. Please log in again.')
      }

      setUser(authUser)

      const { data: memberships, error: membershipError } =
        await supabase
          .from('workspace_members')
          .select('workspace_id, role')
          .eq('user_id', authUser.id)

      if (membershipError) throw membershipError

      if (!memberships || memberships.length === 0) {
        setNoWorkspace(true)
        return
      }

      setNoWorkspace(false)

      // Same workspace selection logic as Tickets.jsx
      let workspaceId = localStorage.getItem('selectedWorkspaceId')

      let currentMembership = memberships.find(
        (item) => item.workspace_id === workspaceId
      )

      if (!currentMembership) {
        currentMembership = memberships[0]
        workspaceId = currentMembership.workspace_id

        localStorage.setItem('selectedWorkspaceId', workspaceId)
      }

      setIsAdmin(['owner', 'admin'].includes(currentMembership.role))

      const [workspaceResult, projectResult, memberResult] =
        await Promise.all([
          supabase
            .from('workspaces')
            .select('id, name, description, created_at')
            .eq('id', workspaceId)
            .single(),

          supabase
            .from('projects')
            .select('id, name, project_key, description')
            .eq('workspace_id', workspaceId)
            .order('created_at', { ascending: true }),

          supabase
            .from('workspace_members')
            .select('user_id, role')
            .eq('workspace_id', workspaceId),
        ])

      if (workspaceResult.error) throw workspaceResult.error
      if (projectResult.error) throw projectResult.error
      if (memberResult.error) throw memberResult.error

      const loadedProjects = projectResult.data || []
      const memberRows = memberResult.data || []

      setWorkspace(workspaceResult.data)
      setProjects(loadedProjects)

      // Member names
      let profileMap = new Map()

      if (memberRows.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in(
            'id',
            memberRows.map((item) => item.user_id)
          )

        if (profilesError) throw profilesError

        profileMap = new Map(
          (profiles || []).map((profile) => [profile.id, profile])
        )
      }

      setMembers(
        memberRows.map((member) => ({
          ...member,
          full_name:
            profileMap.get(member.user_id)?.full_name || 'Unnamed member',
        }))
      )

      // Tickets
      if (loadedProjects.length === 0) {
        setTickets([])
        return
      }

      const { data: ticketData, error: ticketError } = await supabase
        .from('tickets')
        .select(
          'id, ticket_number, title, status, priority, task_type, project_id, assigned_to, due_date, completed_at, created_at'
        )
        .in(
          'project_id',
          loadedProjects.map((project) => project.id)
        )

      if (ticketError) throw ticketError

      setTickets(ticketData || [])
    } catch (err) {
      console.error('Dashboard loading error:', err)

      setError(err.message || 'Unable to load your dashboard.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  /*
   * INITIAL LOAD + WORKSPACE CHANGE
   */
  useEffect(() => {
    loadDashboard()

    function handleWorkspaceChange() {
      loadDashboard()
    }

    window.addEventListener('workspacesUpdated', handleWorkspaceChange)

    return () => {
      window.removeEventListener(
        'workspacesUpdated',
        handleWorkspaceChange
      )
    }
  }, [])

  /*
   * REAL-TIME: refresh when any ticket changes.
   * Enable Realtime for the "tickets" table in Supabase
   * (Database > Replication) for this to fire.
   */
  useEffect(() => {
    const channel = supabase
      .channel('dashboard-tickets')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        () => {
          clearTimeout(reloadTimer.current)

          reloadTimer.current = setTimeout(() => {
            loadDashboard({ silent: true })
          }, 400)
        }
      )
      .subscribe()

    return () => {
      clearTimeout(reloadTimer.current)
      supabase.removeChannel(channel)
    }
  }, [])

  /*
   * DERIVED DATA
   */
  const data = useMemo(() => {
    const projectMap = new Map(
      projects.map((project) => [project.id, project])
    )

    const memberMap = new Map(
      members.map((member) => [member.user_id, member])
    )

    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]))
    const openByPriority = Object.fromEntries(PRIORITIES.map((p) => [p, 0]))
    const openByType = Object.fromEntries(TASK_TYPES.map((t) => [t, 0]))

    const perProject = new Map(
      projects.map((project) => [
        project.id,
        { total: 0, completed: 0, cancelled: 0, open: 0 },
      ])
    )

    const openPerMember = new Map()

    let openCount = 0
    let overdueCount = 0
    let dueSoonCount = 0
    let unassignedOpen = 0

    const attention = []
    const mine = []

    for (const ticket of tickets) {
      const isClosed = CLOSED_STATUSES.includes(ticket.status)

      if (ticket.status in byStatus) {
        byStatus[ticket.status] += 1
      }

      const projectStats = perProject.get(ticket.project_id)

      if (projectStats) {
        projectStats.total += 1

        if (ticket.status === 'Completed') projectStats.completed += 1
        if (ticket.status === 'Cancelled') projectStats.cancelled += 1
        if (!isClosed) projectStats.open += 1
      }

      if (isClosed) continue

      openCount += 1

      if (ticket.priority in openByPriority) {
        openByPriority[ticket.priority] += 1
      }

      openByType[getTaskType(ticket)] += 1

      if (ticket.assigned_to) {
        openPerMember.set(
          ticket.assigned_to,
          (openPerMember.get(ticket.assigned_to) || 0) + 1
        )
      } else {
        unassignedOpen += 1
      }

      if (user && ticket.assigned_to === user.id) {
        mine.push(ticket)
      }

      const days = daysFromToday(ticket.due_date)

      if (days !== null) {
        if (days < 0) {
          overdueCount += 1
          attention.push({ ticket, days })
        } else if (days <= 7) {
          dueSoonCount += 1
          attention.push({ ticket, days })
        }
      }
    }

    // Sort: tickets with due dates first, nearest first
    mine.sort((a, b) => {
      const da = parseDate(a.due_date)
      const db = parseDate(b.due_date)

      if (!da && !db) return 0
      if (!da) return 1
      if (!db) return -1

      return da - db
    })

    attention.sort((a, b) => a.days - b.days)

    const completed = byStatus.Completed
    const cancelled = byStatus.Cancelled
    const activeTotal = tickets.length - cancelled

    const workload = members
      .map((member) => ({
        ...member,
        open: openPerMember.get(member.user_id) || 0,
      }))
      .sort((a, b) => b.open - a.open)

    const projectRows = projects.map((project) => {
      const stats = perProject.get(project.id)
      const denominator = stats.total - stats.cancelled

      return {
        ...project,
        ...stats,
        progress: percent(stats.completed, denominator),
      }
    })

    return {
      projectMap,
      memberMap,
      byStatus,
      openByPriority,
      openByType,
      openCount,
      overdueCount,
      dueSoonCount,
      unassignedOpen,
      completed,
      completionRate: percent(completed, activeTotal),
      workload,
      maxWorkload: Math.max(1, ...workload.map((item) => item.open)),
      projectRows,
      attention: attention.slice(0, 6),
      mine: mine.slice(0, 5),
      mineCount: mine.length,
      adminCount: members.filter((member) =>
        ['owner', 'admin'].includes(member.role)
      ).length,
    }
  }, [tickets, projects, members, user])

  function getMemberName(userId) {
    if (!userId) return 'Unassigned'

    return data.memberMap.get(userId)?.full_name || 'Unknown member'
  }

  /* ----------------------------------------------------------------
   * STATES
   * ---------------------------------------------------------------- */
  if (loading) {
    return (
      <div className="flex items-center gap-3 p-6 text-slate-600 dark:text-slate-300">
        <LoaderCircle className="h-5 w-5 animate-spin" />
        Loading dashboard...
      </div>
    )
  }

  if (noWorkspace) {
    return <Navigate to="/workspaces/new" replace />
  }

  if (error && !workspace) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>

        <button
          type="button"
          onClick={() => loadDashboard()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    )
  }

  const firstName = (
    data.memberMap.get(user?.id)?.full_name || ''
  ).split(' ')[0]

  const totalTickets = tickets.length

  /* ----------------------------------------------------------------
   * RENDER
   * ---------------------------------------------------------------- */
  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
            <LayoutDashboard className="h-6 w-6" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
              Dashboard
            </h1>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {firstName ? `Welcome back, ${firstName}. ` : ''}
              Here is what is happening in{' '}
              {workspace?.name || 'your workspace'}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => loadDashboard({ refresh: true })}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => goToTickets()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Ticket
            </button>
          )}
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* STAT CARDS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          icon={FolderKanban}
          tone="blue"
          label="Projects"
          value={projects.length}
          hint="In this workspace"
          onClick={() => navigate(ROUTES.projects)}
        />

        <StatCard
          icon={Ticket}
          tone="purple"
          label="Tickets"
          value={totalTickets}
          hint={`${data.openCount} open right now`}
          onClick={() => goToTickets()}
        />

        <StatCard
          icon={Users}
          tone="slate"
          label="Members"
          value={members.length}
          hint={`${data.adminCount} owner/admin`}
          onClick={() => navigate(ROUTES.teams)}
        />

        <StatCard
          icon={CheckCircle2}
          tone="green"
          label="Completed"
          value={data.completed}
          hint={`${data.completionRate}% completion rate`}
          onClick={() => goToTickets({ status: 'Completed' })}
        />

        <StatCard
          icon={AlertTriangle}
          tone="red"
          label="Overdue"
          value={data.overdueCount}
          hint={
            data.overdueCount === 0
              ? 'Everything is on track'
              : 'Past due date and still open'
          }
          onClick={() => goToTickets({ due: 'overdue' })}
        />

        <StatCard
          icon={CalendarClock}
          tone="amber"
          label="Due this week"
          value={data.dueSoonCount}
          hint="Due in the next 7 days"
          onClick={() => goToTickets({ due: 'week' })}
        />
      </section>

      {/* STATUS + PRIORITY/TYPE */}
      <section className="grid gap-6 lg:grid-cols-3">
        {/* TICKETS BY STATUS */}
        <div className={`${CARD} lg:col-span-2`}>
          <SectionHeader
            title="Tickets by status"
            subtitle={`${totalTickets} ${
              totalTickets === 1 ? 'ticket' : 'tickets'
            } across all projects`}
            action={
              <span className="rounded-md bg-slate-200 px-2 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {data.completionRate}% done
              </span>
            }
          />

          <div className="space-y-5 p-5">
            {/* SEGMENTED BAR */}
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              {STATUSES.map((status) =>
                data.byStatus[status] > 0 ? (
                  <div
                    key={status}
                    title={`${status}: ${data.byStatus[status]}`}
                    className={`h-full transition-all ${STATUS_BAR[status]}`}
                    style={{
                      width: `${percent(
                        data.byStatus[status],
                        totalTickets
                      )}%`,
                    }}
                  />
                ) : null
              )}
            </div>

            {/* STATUS LIST */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => goToTickets({ status })}
                  title={`View ${status} tickets`}
                  className={`group rounded-lg border border-slate-200 p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:bg-slate-50 hover:shadow-sm dark:border-slate-800 dark:hover:border-blue-700 dark:hover:bg-slate-800/50 ${FOCUS}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${STATUS_BAR[status]}`}
                    />

                    <span className="truncate text-xs font-medium text-slate-500 transition group-hover:text-blue-600 dark:text-slate-400 dark:group-hover:text-blue-400">
                      {status}
                    </span>
                  </div>

                  <p className="mt-2 text-xl font-bold text-slate-800 dark:text-white">
                    {data.byStatus[status]}
                  </p>

                  <p className="text-xs text-slate-400">
                    {percent(data.byStatus[status], totalTickets)}%
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* PRIORITY + TYPE */}
        <div className={CARD}>
          <SectionHeader
            title="Open tickets"
            subtitle="By priority and task type"
            action={
              <button
                type="button"
                onClick={() => goToTickets({ status: 'open' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {data.openCount} open
                <ArrowRight className="h-4 w-4" />
              </button>
            }
          />

          <div className="space-y-3 p-3">
            <div className="space-y-1">
              {PRIORITIES.map((priority) => (
                <MiniBar
                  key={priority}
                  label={priority}
                  count={data.openByPriority[priority]}
                  total={data.openCount}
                  barClass={PRIORITY_BAR[priority]}
                  onClick={() =>
                    goToTickets({ status: 'open', priority })
                  }
                />
              ))}
            </div>

            <div className="space-y-1 border-t border-slate-200 pt-3 dark:border-slate-800">
              {TASK_TYPES.map((type) => (
                <MiniBar
                  key={type}
                  label={type}
                  count={data.openByType[type]}
                  total={data.openCount}
                  barClass={TYPE_BAR[type]}
                  onClick={() =>
                    goToTickets({ status: 'open', task_type: type })
                  }
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PROJECT PROGRESS + TEAM WORKLOAD */}
      <section className="grid gap-6 lg:grid-cols-3">
        {/* PROJECTS */}
        <div className={`${CARD} lg:col-span-2`}>
          <SectionHeader
            title="Project progress"
            subtitle="Completed tickets out of total tickets"
            action={
              <button
                type="button"
                onClick={() => goToTickets()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                View tickets
                <ArrowRight className="h-4 w-4" />
              </button>
            }
          />

          {data.projectRows.length === 0 ? (
            <EmptyRow
              icon={FolderKanban}
              text="No projects yet. Create one from the Tickets page."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.projectRows.slice(0, 6).map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => goToTickets({ project: project.id })}
                  title={`Open ${project.name} tickets`}
                  className={`group block w-full px-5 py-4 text-left ${ROW_HOVER} ${FOCUS}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-medium text-slate-800 transition group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                          {project.name}
                        </h3>

                        <span className="rounded-md bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {project.project_key}
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {project.completed} of{' '}
                        {project.total - project.cancelled} tickets
                        completed
                        {' · '}
                        {project.open} open
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-lg font-bold text-slate-800 dark:text-white">
                        {project.progress}%
                      </span>

                      <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-slate-600 dark:group-hover:text-blue-400" />
                    </div>
                  </div>

                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        project.progress === 100
                          ? 'bg-green-500'
                          : 'bg-blue-600'
                      }`}
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* TEAM WORKLOAD */}
        <div className={CARD}>
          <SectionHeader
            title="Team workload"
            subtitle="Open tickets per member"
            action={
              <button
                type="button"
                onClick={() => navigate(ROUTES.teams)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Team
                <ArrowRight className="h-4 w-4" />
              </button>
            }
          />

          {data.workload.length === 0 ? (
            <EmptyRow icon={Users} text="No team members found." />
          ) : (
            <div className="space-y-1 p-3">
              {data.workload.slice(0, 6).map((member) => (
                <button
                  key={member.user_id}
                  type="button"
                  onClick={() =>
                    goToTickets({
                      assigned_to: member.user_id,
                      status: 'open',
                    })
                  }
                  title={`View ${member.full_name}'s open tickets`}
                  className={`group block w-full rounded-lg px-3 py-2.5 text-left ${ROW_HOVER} ${FOCUS}`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar name={member.full_name} size="h-7 w-7" />

                      <span className="truncate text-sm font-medium text-slate-700 transition group-hover:text-blue-600 dark:text-slate-200 dark:group-hover:text-blue-400">
                        {member.user_id === user?.id
                          ? `${member.full_name} (You)`
                          : member.full_name}
                      </span>
                    </div>

                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      {member.open}
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all group-hover:bg-blue-700"
                      style={{
                        width: `${percent(member.open, data.maxWorkload)}%`,
                      }}
                    />
                  </div>
                </button>
              ))}

              {data.unassignedOpen > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    goToTickets({
                      assigned_to: 'unassigned',
                      status: 'open',
                    })
                  }
                  title="View unassigned open tickets"
                  className={`mt-2 flex w-full items-center justify-between rounded-lg border border-dashed border-slate-300 px-3 py-2 text-left text-sm transition hover:border-blue-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-blue-700 dark:hover:bg-slate-800/50 ${FOCUS}`}
                >
                  <span className="text-slate-500 dark:text-slate-400">
                    Unassigned open tickets
                  </span>

                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {data.unassignedOpen}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* MY TICKETS + NEEDS ATTENTION */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* MY TICKETS */}
        <div className={CARD}>
          <SectionHeader
            title="My tickets"
            subtitle={`${data.mineCount} open and assigned to you`}
            action={
              data.mineCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    goToTickets({
                      assigned_to: user?.id,
                      status: 'open',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  View all
                  <ArrowRight className="h-4 w-4" />
                </button>
              )
            }
          />

          {data.mine.length === 0 ? (
            <EmptyRow
              icon={CheckCircle2}
              text="Nothing assigned to you right now."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.mine.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() =>
                    goToTickets({
                      project: ticket.project_id,
                      assigned_to: user?.id,
                      status: 'open',
                    })
                  }
                  className={`group flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left ${ROW_HOVER} ${FOCUS}`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800 transition group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                      {ticket.title}
                    </p>

                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {data.projectMap.get(ticket.project_id)?.project_key}
                      {' · '}
                      Due {formatDate(ticket.due_date)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${priorityStyle(
                        ticket.priority
                      )}`}
                    >
                      {ticket.priority}
                    </span>

                    <span
                      className={`hidden rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-flex ${statusStyle(
                        ticket.status
                      )}`}
                    >
                      {ticket.status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* NEEDS ATTENTION */}
        <div className={CARD}>
          <SectionHeader
            title="Needs attention"
            subtitle="Overdue and due within 7 days"
            action={
              data.overdueCount > 0 && (
                <button
                  type="button"
                  onClick={() => goToTickets({ due: 'overdue' })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {data.overdueCount} overdue
                  <ArrowRight className="h-4 w-4" />
                </button>
              )
            }
          />

          {data.attention.length === 0 ? (
            <EmptyRow
              icon={CalendarClock}
              text="No overdue or upcoming deadlines."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.attention.map(({ ticket, days }) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() =>
                    goToTickets({
                      project: ticket.project_id,
                      due: days < 0 ? 'overdue' : 'week',
                    })
                  }
                  className={`group flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left ${ROW_HOVER} ${FOCUS}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={getMemberName(ticket.assigned_to)} />

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 transition group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                        {ticket.title}
                      </p>

                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {getMemberName(ticket.assigned_to)}
                        {' · '}
                        {data.projectMap.get(ticket.project_id)?.project_key}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      days < 0
                        ? statusStyle('Cancelled')
                        : days <= 2
                        ? priorityStyle('Medium')
                        : statusStyle('In Progress')
                    }`}
                  >
                    {days < 0
                      ? `${Math.abs(days)}d overdue`
                      : days === 0
                      ? 'Due today'
                      : `Due in ${days}d`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

export default Dashboard