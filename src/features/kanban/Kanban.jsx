import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Kanban as KanbanIcon,
  RefreshCw,
  LoaderCircle,
  AlertCircle,
  ChevronDown,
  Check,
  Search,
  SlidersHorizontal,
  X,
  CalendarDays,
  Pencil,
} from 'lucide-react'

import { supabase } from '../../lib/supabaseClient'

/* ------------------------------------------------------------------
 * CONSTANTS (same values as Tickets.jsx)
 * ------------------------------------------------------------------ */
const PRIORITIES = ['High', 'Medium', 'Low']

const STATUSES = [
  'To Do',
  'In Progress',
  'In Review',
  'Completed',
  'Cancelled',
]

const TASK_TYPES = ['Frontend', 'Backend']

const CLOSED_STATUSES = ['Completed', 'Cancelled']

const STATUS_DOT = {
  'To Do': 'bg-orange-500',
  'In Progress': 'bg-blue-500',
  'In Review': 'bg-purple-500',
  Completed: 'bg-green-500',
  Cancelled: 'bg-red-500',
}

const PRIORITY_BORDER = {
  High: 'border-l-red-500',
  Medium: 'border-l-amber-500',
  Low: 'border-l-green-500',
}

const PRIORITY_ORDER = { High: 1, Medium: 2, Low: 3 }

const FIELD =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'

const LABEL =
  'mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400'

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

function isOverdue(ticket) {
  if (CLOSED_STATUSES.includes(ticket.status)) return false

  const due = parseDate(ticket.due_date)

  return !!due && due < startOfToday()
}

function getTaskType(ticket) {
  const type =
    ticket.task_type || ticket.type || ticket.taskType || 'Frontend'

  return String(type).toLowerCase() === 'backend'
    ? 'Backend'
    : 'Frontend'
}

function taskTypeStyle(type) {
  if (type === 'Backend') {
    return 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
  }

  return 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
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

// Order inside a column: priority, then nearest due date, then ticket number
function compareTickets(a, b) {
  const priorityDiff =
    (PRIORITY_ORDER[a.priority] || 4) - (PRIORITY_ORDER[b.priority] || 4)

  if (priorityDiff !== 0) return priorityDiff

  const da = parseDate(a.due_date)
  const db = parseDate(b.due_date)

  if (da && db && da - db !== 0) return da - db
  if (da && !db) return -1
  if (!da && db) return 1

  return (a.ticket_number || 0) - (b.ticket_number || 0)
}

function Avatar({ name, size = 'h-6 w-6' }) {
  return (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300`}
    >
      {(name || '?').charAt(0).toUpperCase()}
    </span>
  )
}

/* ------------------------------------------------------------------
 * KANBAN
 * ------------------------------------------------------------------ */
function Kanban() {
  const navigate = useNavigate()

  const [workspace, setWorkspace] = useState(null)
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])
  const [tickets, setTickets] = useState([])
  const [currentUser, setCurrentUser] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)

  const [selectedProject, setSelectedProject] = useState(null)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)

  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const [search, setSearch] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [showCancelled, setShowCancelled] = useState(false)

  const [filters, setFilters] = useState({
    assigned_to: 'all',
    priority: 'all',
    task_type: 'all',
  })

  const [draggingId, setDraggingId] = useState(null)
  const [dragOverStatus, setDragOverStatus] = useState(null)

  const [activeTicketId, setActiveTicketId] = useState(null)

  const [error, setError] = useState('')

  const projectDropdownRef = useRef(null)
  const filtersRef = useRef(null)
  const reloadTimer = useRef(null)

  /*
   * LOAD BOARD DATA
   * silent = true is used by realtime updates (no spinner).
   */
  async function loadBoard({ refresh = false, silent = false } = {}) {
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

      const user = userData.user

      if (!user) {
        throw new Error('Please log in to view the board.')
      }

      setCurrentUser(user)

      const { data: memberships, error: membershipError } =
        await supabase
          .from('workspace_members')
          .select('workspace_id, role')
          .eq('user_id', user.id)

      if (membershipError) throw membershipError

      if (!memberships || memberships.length === 0) {
        setWorkspace(null)
        setProjects([])
        setMembers([])
        setTickets([])

        throw new Error('You have not joined a workspace yet.')
      }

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
            .select('id, name')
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

      if (loadedProjects.length > 0) {
        setSelectedProject((previous) => {
          if (
            previous &&
            loadedProjects.some((project) => project.id === previous.id)
          ) {
            return loadedProjects.find(
              (project) => project.id === previous.id
            )
          }

          return loadedProjects[0]
        })
      } else {
        setSelectedProject(null)
      }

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
        .select('*')
        .in(
          'project_id',
          loadedProjects.map((project) => project.id)
        )
        .order('ticket_number', { ascending: true })

      if (ticketError) throw ticketError

      setTickets(ticketData || [])
    } catch (err) {
      setError(err.message || 'Could not load the board.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  /*
   * INITIAL LOAD + WORKSPACE CHANGE
   */
  useEffect(() => {
    loadBoard()

    function handleWorkspaceChange() {
      loadBoard()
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
   * REAL-TIME: cards move live when a teammate changes a ticket.
   * Enable Realtime for the "tickets" table in Supabase
   * (Database > Replication) for this to fire.
   */
  useEffect(() => {
    const channel = supabase
      .channel('kanban-tickets')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        () => {
          clearTimeout(reloadTimer.current)

          reloadTimer.current = setTimeout(() => {
            loadBoard({ silent: true })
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
   * CLOSE DROPDOWNS ON OUTSIDE CLICK
   */
  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        projectDropdownRef.current &&
        !projectDropdownRef.current.contains(event.target)
      ) {
        setProjectDropdownOpen(false)
      }

      if (
        filtersRef.current &&
        !filtersRef.current.contains(event.target)
      ) {
        setFiltersOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
    }
  }, [])

  /*
   * HELPERS
   */
  function getMemberName(userId) {
    if (!userId) return 'Unassigned'

    return (
      members.find((member) => member.user_id === userId)?.full_name ||
      'Unknown member'
    )
  }

  function getTicketKey(ticket) {
    const key = selectedProject?.project_key || ''

    return ticket.ticket_number ? `${key}-${ticket.ticket_number}` : key
  }

  /*
   * MOVE A TICKET TO ANOTHER COLUMN
   * Optimistic update: the card moves instantly and rolls back
   * if Supabase returns an error.
   * Same completed_at logic as handleStatusChange in Tickets.jsx.
   */
  async function moveTicket(ticket, status) {
    if (!ticket || ticket.status === status) return

    const completedAt =
      status === 'Completed' ? new Date().toISOString() : null

    setUpdatingId(ticket.id)
    setError('')

    setTickets((previous) =>
      previous.map((item) =>
        item.id === ticket.id
          ? { ...item, status, completed_at: completedAt }
          : item
      )
    )

    try {
      const { error: updateError } = await supabase
        .from('tickets')
        .update({ status, completed_at: completedAt })
        .eq('id', ticket.id)

      if (updateError) throw updateError
    } catch (err) {
      // Roll back only this ticket
      setTickets((previous) =>
        previous.map((item) => (item.id === ticket.id ? ticket : item))
      )

      setError(err.message || 'Could not update ticket status.')
    } finally {
      setUpdatingId(null)
    }
  }

  /*
   * DRAG AND DROP (native HTML5, no library needed)
   */
  function handleDragStart(event, ticket) {
    setDraggingId(ticket.id)

    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(ticket.id))
  }

  function handleDragEnd() {
    setDraggingId(null)
    setDragOverStatus(null)
  }

  function handleDragOver(event, status) {
    event.preventDefault()

    event.dataTransfer.dropEffect = 'move'

    if (dragOverStatus !== status) {
      setDragOverStatus(status)
    }
  }

  function handleDrop(event, status) {
    event.preventDefault()

    const id = draggingId ?? event.dataTransfer.getData('text/plain')

    setDraggingId(null)
    setDragOverStatus(null)

    const ticket = tickets.find((item) => String(item.id) === String(id))

    if (ticket) {
      moveTicket(ticket, status)
    }
  }

  /*
   * FILTERED + GROUPED TICKETS
   */
  const visibleStatuses = showCancelled
    ? STATUSES
    : STATUSES.filter((status) => status !== 'Cancelled')

  const columns = useMemo(() => {
    const grouped = Object.fromEntries(STATUSES.map((s) => [s, []]))

    if (!selectedProject) return grouped

    const query = search.trim().toLowerCase()

    for (const ticket of tickets) {
      if (ticket.project_id !== selectedProject.id) continue

      if (query && !(ticket.title || '').toLowerCase().includes(query)) {
        continue
      }

      if (onlyMine && ticket.assigned_to !== currentUser?.id) continue

      if (filters.assigned_to !== 'all') {
        if (filters.assigned_to === 'unassigned') {
          if (ticket.assigned_to) continue
        } else if (ticket.assigned_to !== filters.assigned_to) {
          continue
        }
      }

      if (filters.priority !== 'all' && ticket.priority !== filters.priority) {
        continue
      }

      if (
        filters.task_type !== 'all' &&
        getTaskType(ticket) !== filters.task_type
      ) {
        continue
      }

      if (grouped[ticket.status]) {
        grouped[ticket.status].push(ticket)
      }
    }

    for (const status of STATUSES) {
      grouped[status].sort(compareTickets)
    }

    return grouped
  }, [tickets, selectedProject, search, onlyMine, filters, currentUser])

  const shownCount = visibleStatuses.reduce(
    (sum, status) => sum + columns[status].length,
    0
  )

  const activeFilterCount = Object.values(filters).filter(
    (value) => value !== 'all'
  ).length

  function clearFilters() {
    setFilters({
      assigned_to: 'all',
      priority: 'all',
      task_type: 'all',
    })
  }

  const activeTicket = activeTicketId
    ? tickets.find((ticket) => ticket.id === activeTicketId)
    : null

  /* ----------------------------------------------------------------
   * LOADING
   * ---------------------------------------------------------------- */
  if (loading) {
    return (
      <div className="flex items-center gap-3 p-6 text-slate-600 dark:text-slate-300">
        <LoaderCircle className="h-5 w-5 animate-spin" />
        Loading board...
      </div>
    )
  }

  /* ----------------------------------------------------------------
   * RENDER
   * ---------------------------------------------------------------- */
  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
            <KanbanIcon className="h-6 w-6" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
              Kanban Board
            </h1>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Drag tickets across stages in{' '}
              {workspace?.name || 'your workspace'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadBoard({ refresh: true })}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
          />
          Refresh
        </button>
      </div>

      {/* ERROR */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <KanbanIcon className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />

          <h3 className="mt-3 font-semibold text-slate-700 dark:text-slate-200">
            No projects found
          </h3>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create a project on the Tickets page to start using the board.
          </p>

          <button
            type="button"
            onClick={() => navigate('/tickets')}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            Go to Tickets
          </button>
        </div>
      ) : (
        <>
          {/* TOOLBAR */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {/* PROJECT DROPDOWN */}
              <div ref={projectDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setProjectDropdownOpen((current) => !current)
                  }
                  className="inline-flex min-w-[220px] items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span className="truncate">
                    {selectedProject?.name || 'Select project'}
                  </span>

                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      projectDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {projectDropdownOpen && (
                  <div className="absolute left-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="max-h-72 overflow-y-auto py-1">
                      {projects.map((project) => {
                        const selected = project.id === selectedProject?.id

                        return (
                          <button
                            key={project.id}
                            type="button"
                            onClick={() => {
                              setSelectedProject(project)
                              setProjectDropdownOpen(false)
                            }}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <div className="min-w-0">
                              <div
                                className={`truncate font-medium ${
                                  selected
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {project.name}
                              </div>

                              <div className="mt-0.5 text-xs text-slate-400">
                                {project.project_key}
                              </div>
                            </div>

                            {selected && (
                              <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* SEARCH */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search tickets..."
                  className="w-56 rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>

              {/* FILTERS */}
              <div ref={filtersRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((current) => !current)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition ${
                    filtersOpen || activeFilterCount > 0
                      ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filters

                  {activeFilterCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-bold text-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {filtersOpen && (
                  <div className="absolute left-0 top-full z-40 mt-2 w-[300px] rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between">
                      <h3 className="font-semibold text-slate-800 dark:text-white">
                        Filters
                      </h3>

                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Clear all
                        </button>
                      )}
                    </div>

                    <div className="space-y-4">
                      {/* ASSIGNED TO */}
                      <div>
                        <label className={LABEL}>Assigned To</label>

                        <select
                          value={filters.assigned_to}
                          onChange={(event) =>
                            setFilters({
                              ...filters,
                              assigned_to: event.target.value,
                            })
                          }
                          className={FIELD}
                        >
                          <option value="all">All employees</option>
                          <option value="unassigned">Unassigned</option>

                          {members.map((member) => (
                            <option
                              key={member.user_id}
                              value={member.user_id}
                            >
                              {member.full_name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* PRIORITY */}
                      <div>
                        <label className={LABEL}>Priority</label>

                        <select
                          value={filters.priority}
                          onChange={(event) =>
                            setFilters({
                              ...filters,
                              priority: event.target.value,
                            })
                          }
                          className={FIELD}
                        >
                          <option value="all">All priorities</option>

                          {PRIORITIES.map((priority) => (
                            <option key={priority} value={priority}>
                              {priority}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* TASK TYPE */}
                      <div>
                        <label className={LABEL}>Task Type</label>

                        <select
                          value={filters.task_type}
                          onChange={(event) =>
                            setFilters({
                              ...filters,
                              task_type: event.target.value,
                            })
                          }
                          className={FIELD}
                        >
                          <option value="all">All task types</option>

                          {TASK_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* TOGGLES */}
            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600 dark:text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={onlyMine}
                  onChange={(event) => setOnlyMine(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                My tickets
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={showCancelled}
                  onChange={(event) => setShowCancelled(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Show cancelled
              </label>
            </div>
          </div>

          {/* BOARD CARD */}
          {selectedProject && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-800 dark:text-white">
                      {selectedProject.name}
                    </h2>

                    <span className="rounded-md bg-slate-200 px-2 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {selectedProject.project_key}
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {shownCount} {shownCount === 1 ? 'ticket' : 'tickets'}
                  </p>
                </div>
              </div>

              {/* COLUMNS */}
              <div className="flex gap-4 overflow-x-auto p-4">
                {visibleStatuses.map((status) => {
                  const columnTickets = columns[status]
                  const isDropTarget =
                    dragOverStatus === status && draggingId !== null

                  return (
                    <div
                      key={status}
                      onDragOver={(event) => handleDragOver(event, status)}
                      onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) {
                          setDragOverStatus(null)
                        }
                      }}
                      onDrop={(event) => handleDrop(event, status)}
                      className={`flex min-w-[280px] flex-1 flex-col rounded-xl border bg-slate-50 transition dark:bg-slate-900/70 ${
                        isDropTarget
                          ? 'border-blue-400 ring-2 ring-blue-100 dark:border-blue-700 dark:ring-blue-900'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {/* COLUMN HEADER */}
                      <div className="flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[status]}`}
                          />

                          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                            {status}
                          </h3>
                        </div>

                        <span
                          className={`inline-flex min-w-6 items-center justify-center rounded-full border px-2 py-0.5 text-xs font-semibold ${statusStyle(
                            status
                          )}`}
                        >
                          {columnTickets.length}
                        </span>
                      </div>

                      {/* COLUMN BODY */}
                      <div className="max-h-[calc(100vh-22rem)] min-h-[160px] flex-1 space-y-3 overflow-y-auto px-3 pb-3">
                        {columnTickets.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center text-xs text-slate-400 dark:border-slate-700">
                            No tickets
                          </div>
                        ) : (
                          columnTickets.map((ticket) => {
                            const taskType = getTaskType(ticket)
                            const overdue = isOverdue(ticket)

                            return (
                              <div
                                key={ticket.id}
                                draggable
                                onDragStart={(event) =>
                                  handleDragStart(event, ticket)
                                }
                                onDragEnd={handleDragEnd}
                                onClick={() => setActiveTicketId(ticket.id)}
                                className={`cursor-grab rounded-lg border border-l-4 border-slate-200 bg-white p-3 shadow-sm transition hover:shadow-md active:cursor-grabbing dark:border-slate-700 dark:bg-slate-800 ${
                                  PRIORITY_BORDER[ticket.priority] ||
                                  'border-l-slate-300'
                                } ${
                                  draggingId === ticket.id ? 'opacity-40' : ''
                                } ${
                                  updatingId === ticket.id ? 'opacity-70' : ''
                                }`}
                              >
                                {/* KEY + TYPE */}
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-slate-400">
                                    {getTicketKey(ticket)}
                                  </span>

                                  <span
                                    className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${taskTypeStyle(
                                      taskType
                                    )}`}
                                  >
                                    {taskType}
                                  </span>
                                </div>

                                {/* TITLE */}
                                <p className="mt-2 line-clamp-2 break-words text-sm font-medium text-slate-800 dark:text-slate-100">
                                  {ticket.title}
                                </p>

                                {/* PRIORITY + DUE */}
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${priorityStyle(
                                      ticket.priority
                                    )}`}
                                  >
                                    {ticket.priority}
                                  </span>

                                  {ticket.due_date && (
                                    <span
                                      className={`inline-flex items-center gap-1 text-xs ${
                                        overdue
                                          ? 'font-semibold text-red-600 dark:text-red-400'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      <CalendarDays className="h-3.5 w-3.5" />
                                      {overdue
                                        ? `Overdue · ${formatDate(ticket.due_date)}`
                                        : formatDate(ticket.due_date)}
                                    </span>
                                  )}
                                </div>

                                {/* ASSIGNEE + MOVE */}
                                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <Avatar
                                      name={getMemberName(ticket.assigned_to)}
                                    />

                                    <span className="truncate text-xs text-slate-600 dark:text-slate-300">
                                      {getMemberName(ticket.assigned_to)}
                                    </span>
                                  </div>

                                  {/* Touch-friendly alternative to dragging */}
                                  <select
                                    value={ticket.status}
                                    disabled={updatingId === ticket.id}
                                    onClick={(event) => event.stopPropagation()}
                                    onChange={(event) =>
                                      moveTicket(ticket, event.target.value)
                                    }
                                    aria-label="Move ticket to another status"
                                    className="max-w-[110px] rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[11px] text-slate-600 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    {STATUSES.map((option) => (
                                      <option key={option} value={option}>
                                        {option}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* TICKET DETAILS MODAL */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            {/* MODAL HEADER */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-400">
                  {getTicketKey(activeTicket)}
                </p>

                <h2 className="mt-1 break-words text-xl font-semibold text-slate-800 dark:text-white">
                  {activeTicket.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setActiveTicketId(null)}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              {/* BADGES */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusStyle(
                    activeTicket.status
                  )}`}
                >
                  {activeTicket.status}
                </span>

                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${priorityStyle(
                    activeTicket.priority
                  )}`}
                >
                  {activeTicket.priority}
                </span>

                <span
                  className={`inline-flex rounded-md px-2 py-1 text-[11px] font-semibold ${taskTypeStyle(
                    getTaskType(activeTicket)
                  )}`}
                >
                  {getTaskType(activeTicket)}
                </span>
              </div>

              {/* DESCRIPTION */}
              <div>
                <label className={LABEL}>Task Details</label>

                <p className="whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">
                  {activeTicket.description || '—'}
                </p>
              </div>

              {/* DETAILS GRID */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL}>Assigned To</label>

                  <div className="flex items-center gap-2">
                    <Avatar
                      name={getMemberName(activeTicket.assigned_to)}
                      size="h-7 w-7"
                    />

                    <span className="text-sm text-slate-700 dark:text-slate-200">
                      {getMemberName(activeTicket.assigned_to)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className={LABEL}>Assigned Date</label>

                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    {formatDate(activeTicket.assigned_at)}
                  </p>
                </div>

                <div>
                  <label className={LABEL}>Due Date</label>

                  <p
                    className={`text-sm ${
                      isOverdue(activeTicket)
                        ? 'font-semibold text-red-600 dark:text-red-400'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {formatDate(activeTicket.due_date)}
                  </p>
                </div>

                <div>
                  <label className={LABEL}>Completion Date</label>

                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    {formatDate(activeTicket.completed_at)}
                  </p>
                </div>
              </div>

              {/* FOOTER */}
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTicketId(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Close
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate('/tickets')}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit in Tickets
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Kanban