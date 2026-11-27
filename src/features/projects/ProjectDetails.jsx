
import { useEffect, useMemo, useState } from 'react'

import {
  Link,
  useNavigate,
  useParams,
} from 'react-router-dom'

import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  Clock3,
  KanbanSquare,
  ListTodo,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Ticket,
  Users,
} from 'lucide-react'

import { supabase } from '../../lib/supabaseClient'
import ProjectMembers from './ProjectMembers'

function ProjectDetails() {
  const { projectId } = useParams()
  const navigate = useNavigate()

  const [project, setProject] = useState(null)
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Team search is controlled here so there is only
  // one Team section and one search box.
  const [teamSearch, setTeamSearch] = useState('')

  async function loadProject() {
    setLoading(true)
    setError('')

    try {
      const {
        data: projectData,
        error: projectError,
      } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single()

      if (projectError) {
        throw projectError
      }

      const {
        data: ticketData,
        error: ticketError,
      } = await supabase
        .from('tickets')
        .select(
          `
            id,
            title,
            ticket_number,
            status,
            priority,
            assigned_to,
            created_at,
            due_date
          `
        )
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })

      if (ticketError) {
        throw ticketError
      }

      setProject(projectData)
      setTickets(ticketData || [])
    } catch (err) {
      setError(
        err.message || 'Unable to load project.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (projectId) {
      loadProject()
    }
  }, [projectId])

  const statistics = useMemo(() => {
    const total = tickets.length

    const todo = tickets.filter(
      (ticket) => ticket.status === 'To Do'
    ).length

    const inProgress = tickets.filter(
      (ticket) => ticket.status === 'In Progress'
    ).length

    const completed = tickets.filter(
      (ticket) => ticket.status === 'Completed'
    ).length

    const inReview = tickets.filter(
      (ticket) => ticket.status === 'In Review'
    ).length

    const high = tickets.filter(
      (ticket) => ticket.priority === 'High'
    ).length

    const medium = tickets.filter(
      (ticket) => ticket.priority === 'Medium'
    ).length

    const low = tickets.filter(
      (ticket) => ticket.priority === 'Low'
    ).length

    // Members are users who currently have at least
    // one ticket assigned to them in this project.
    const memberCount = new Set(
      tickets
        .map((ticket) => ticket.assigned_to)
        .filter(Boolean)
    ).size

    const progress =
      total > 0
        ? Math.round((completed / total) * 100)
        : 0

    return {
      total,
      memberCount,
      todo,
      inProgress,
      completed,
      inReview,
      high,
      medium,
      low,
      progress,
    }
  }, [tickets])

  const recentTickets = tickets.slice(0, 5)

  // Open Tickets page with project + priority filters.
  function openPriority(priority) {
    navigate(
      `/tickets?project=${encodeURIComponent(
        projectId
      )}&priority=${encodeURIComponent(priority)}`
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <LoaderCircle
            size={20}
            className="animate-spin"
          />

          Loading project...
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 dark:border-red-900 dark:bg-red-950/40">
        <div className="flex items-start gap-3">
          <CircleDot
            size={20}
            className="mt-0.5 text-red-600"
          />

          <div>
            <h2 className="font-semibold text-red-800 dark:text-red-300">
              Unable to load project
            </h2>

            <p className="mt-1 text-sm text-red-700 dark:text-red-400">
              {error}
            </p>

            <Link
              to="/projects"
              className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-red-700 underline dark:text-red-300"
            >
              <ArrowLeft size={15} />
              Back to Projects
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold text-slate-800 dark:text-white">
          Project not found
        </h2>

        <Link
          to="/projects"
          className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600"
        >
          <ArrowLeft size={15} />
          Back to Projects
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">

      {/* =====================================================
          TOP NAVIGATION
      ====================================================== */}
      <div className="flex items-center justify-between">
        <Link
          to="/projects"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-blue-600 dark:text-slate-400"
        >
          <ArrowLeft size={16} />
          Projects
        </Link>

        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Pencil size={15} />
          Edit Project
        </button>
      </div>

      {/* =====================================================
          PROJECT HEADER
      ====================================================== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">

          <div className="min-w-0">

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                {project.project_key}
              </span>

              <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
                Active
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {project.name}
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
              {project.description ||
                'No project description provided.'}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">

              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} />

                Created{' '}
                {new Date(
                  project.created_at
                ).toLocaleDateString()}
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Ticket size={14} />

                {statistics.total} tickets
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Users size={14} />

                {statistics.memberCount}{' '}
                {statistics.memberCount === 1
                  ? 'member'
                  : 'members'}
              </span>

            </div>
          </div>

          {/* Progress */}
          <div className="w-full shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:w-64 dark:border-slate-800 dark:bg-slate-950">

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Project Progress
              </span>

              <span className="text-lg font-bold text-slate-900 dark:text-white">
                {statistics.progress}%
              </span>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{
                  width: `${statistics.progress}%`,
                }}
              />
            </div>

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {statistics.completed} of{' '}
              {statistics.total} tickets completed
            </p>
          </div>

        </div>
      </section>

      {/* =====================================================
          STATISTICS
      ====================================================== */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">

        <StatCard
          icon={<ListTodo size={19} />}
          label="Total Tickets"
          value={statistics.total}
        />

        <StatCard
          icon={<Clock3 size={19} />}
          label="In Progress"
          value={statistics.inProgress}
        />

        <StatCard
          icon={<CheckCircle2 size={19} />}
          label="Completed"
          value={statistics.completed}
        />

        <StatCard
          icon={<Users size={19} />}
          label="Team Members"
          value={statistics.memberCount}
        />

      </div>

      {/* =====================================================
          MAIN CONTENT
      ====================================================== */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">

        {/* ===================================================
            RECENT TICKETS
        ==================================================== */}
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">

          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">

            <div>
              <h2 className="font-semibold text-slate-800 dark:text-white">
                Recent Tickets
              </h2>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Latest work happening in this project
              </p>
            </div>

            <Link
              to={`/tickets?project=${projectId}`}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              View all
              <ArrowRight size={15} />
            </Link>

          </div>

          {recentTickets.length === 0 ? (
            <div className="px-5 py-12 text-center">

              <Ticket
                size={32}
                className="mx-auto text-slate-400"
              />

              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                No tickets yet
              </p>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Create a ticket to start tracking work.
              </p>

            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">

              {recentTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-950"
                >

                  <div className="min-w-0">

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium text-blue-600 dark:text-blue-400">
                        {project.project_key}-
                        {ticket.ticket_number}
                      </span>

                      <span className="text-xs text-slate-400">
                        •
                      </span>

                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {ticket.priority}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-sm font-medium text-slate-800 dark:text-white">
                      {ticket.title}
                    </p>

                  </div>

                  <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {ticket.status}
                  </span>

                </div>
              ))}

            </div>
          )}

        </section>

        {/* ===================================================
            TEAM
        ==================================================== */}
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">

          {/* ONLY Team header */}
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">

            <div>
              <h2 className="font-semibold text-slate-800 dark:text-white">
                Team
              </h2>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                People currently working on tickets
              </p>
            </div>

            {/* ONLY Team search */}
            <div className="relative w-full sm:w-48">

              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={teamSearch}
                onChange={(event) =>
                  setTeamSearch(event.target.value)
                }
                placeholder="Search team..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
              />

            </div>

          </div>

          <div className="max-h-[430px] overflow-y-auto px-5">

            <ProjectMembers
              projectId={projectId}
              searchQuery={teamSearch}
            />

          </div>

        </section>

      </div>

      {/* =====================================================
          PRIORITY + STATUS SUMMARY
      ====================================================== */}
      <div className="grid gap-6 lg:grid-cols-2">

        {/* ===================================================
            WORK STATUS
        ==================================================== */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">

          <div className="flex items-center gap-2">

            <BarChart3
              size={18}
              className="text-slate-500"
            />

            <h2 className="font-semibold text-slate-800 dark:text-white">
              Work Status
            </h2>

          </div>

          <div className="mt-5 space-y-4">

            <ProgressRow
              label="To Do"
              value={statistics.todo}
              total={statistics.total}
            />

            <ProgressRow
              label="In Progress"
              value={statistics.inProgress}
              total={statistics.total}
            />

            <ProgressRow
              label="In Review"
              value={statistics.inReview}
              total={statistics.total}
            />

            <ProgressRow
              label="Completed"
              value={statistics.completed}
              total={statistics.total}
            />

          </div>

        </section>

        {/* ===================================================
            PRIORITY OVERVIEW
        ==================================================== */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">

          <div className="flex items-center gap-2">

            <CircleDot
              size={18}
              className="text-slate-500"
            />

            <h2 className="font-semibold text-slate-800 dark:text-white">
              Priority Overview
            </h2>

          </div>

          <div className="mt-5 grid grid-cols-3 gap-3">

            <PriorityCard
              label="High"
              value={statistics.high}
              onClick={() =>
                openPriority('High')
              }
            />

            <PriorityCard
              label="Medium"
              value={statistics.medium}
              onClick={() =>
                openPriority('Medium')
              }
            />

            <PriorityCard
              label="Low"
              value={statistics.low}
              onClick={() =>
                openPriority('Low')
              }
            />

          </div>

        </section>

      </div>

      {/* =====================================================
          QUICK ACTIONS
      ====================================================== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">

        <h2 className="font-semibold text-slate-800 dark:text-white">
          Quick Actions
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">

          <button
            type="button"
            onClick={() =>
              navigate(
                `/tickets?project=${projectId}&create=true`
              )
            }
            className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-800 dark:hover:border-blue-900 dark:hover:bg-blue-950/30"
          >

            <div className="flex items-center gap-3">

              <div className="rounded-lg bg-blue-100 p-2 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                <Plus size={18} />
              </div>

              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-white">
                  Create Ticket
                </p>

                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Add new project work
                </p>
              </div>

            </div>

            <ArrowRight
              size={16}
              className="text-slate-400 transition group-hover:translate-x-1"
            />

          </button>

          <Link
            to={`/tickets?project=${projectId}`}
            className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-800 dark:hover:border-blue-900 dark:hover:bg-blue-950/30"
          >

            <div className="flex items-center gap-3">

              <div className="rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <ListTodo size={18} />
              </div>

              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-white">
                  View Tickets
                </p>

                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Manage project tickets
                </p>
              </div>

            </div>

            <ArrowRight
              size={16}
              className="text-slate-400 transition group-hover:translate-x-1"
            />

          </Link>

          <Link
            to={`/kanban?project=${projectId}`}
            className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-800 dark:hover:border-blue-900 dark:hover:bg-blue-950/30"
          >

            <div className="flex items-center gap-3">

              <div className="rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <KanbanSquare size={18} />
              </div>

              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-white">
                  Open Kanban
                </p>

                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Manage work visually
                </p>
              </div>

            </div>

            <ArrowRight
              size={16}
              className="text-slate-400 transition group-hover:translate-x-1"
            />

          </Link>

        </div>

      </section>

    </div>
  )
}

/* =========================================================
   STAT CARD
========================================================= */

function StatCard({ icon, label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">

      <div className="flex items-center justify-between">

        <div className="rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {icon}
        </div>

        <span className="text-2xl font-bold text-slate-900 dark:text-white">
          {value}
        </span>

      </div>

      <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
        {label}
      </p>

    </div>
  )
}

/* =========================================================
   PROGRESS ROW
========================================================= */

function ProgressRow({ label, value, total }) {
  const percentage =
    total > 0
      ? Math.round((value / total) * 100)
      : 0

  return (
    <div>

      <div className="flex items-center justify-between text-sm">

        <span className="text-slate-600 dark:text-slate-300">
          {label}
        </span>

        <span className="font-medium text-slate-800 dark:text-white">
          {value}
        </span>

      </div>

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">

        <div
          className="h-full rounded-full bg-blue-600 transition-all"
          style={{
            width: `${percentage}%`,
          }}
        />

      </div>

    </div>
  )
}

/* =========================================================
   PRIORITY CARD
========================================================= */

function PriorityCard({
  label,
  value,
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl bg-slate-50 p-4 text-left transition hover:bg-blue-50 hover:ring-1 hover:ring-blue-200 dark:bg-slate-950 dark:hover:bg-blue-950/30 dark:hover:ring-blue-900"
    >

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {label}
      </p>

      <p className="mt-1 text-xl font-bold text-slate-800 dark:text-white">
        {value}
      </p>

      <p className="mt-1 text-[11px] text-blue-600 opacity-0 transition group-hover:opacity-100">
        View tickets
      </p>

    </button>
  )
}

export default ProjectDetails
