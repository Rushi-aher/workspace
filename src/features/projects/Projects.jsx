import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  FolderKanban,
  Plus,
  X,
  LoaderCircle,
  Trash2,
  Search,
  Ticket,
  CheckCircle2,
  Clock3,
  MoreVertical,
  ExternalLink,
  Pencil,
  Users,
} from 'lucide-react'

import { supabase } from '../../lib/supabaseClient'

const EMPTY_STATS = {
  total: 0,
  open: 0,
  inProgress: 0,
  done: 0,
  high: 0,
}

async function fetchProjects(workspaceId) {
  if (!workspaceId) {
    return {
      projects: [],
      ticketStats: {},
      memberStats: {},
      workspaceId: null,
      isOwner: false,
    }
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError

  if (!user) {
    throw new Error('Please log in to view projects.')
  }

  const {
    data: membership,
    error: membershipError,
  } = await supabase
    .from('workspace_members')
    .select('workspace_id, role')
    .eq('user_id', user.id)
    .eq('workspace_id', workspaceId)
    .maybeSingle()

  if (membershipError) throw membershipError

  if (!membership) {
    localStorage.removeItem('selectedWorkspaceId')

    throw new Error(
      'The selected workspace could not be found. Please select a workspace from the sidebar.'
    )
  }

  const {
    data: projectData,
    error: projectsError,
  } = await supabase
    .from('projects')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })

  if (projectsError) throw projectsError

  const projects = projectData || []

  if (projects.length === 0) {
    return {
      projects: [],
      ticketStats: {},
      memberStats: {},
      workspaceId,
      isOwner: membership.role === 'owner',
    }
  }

  const projectIds = projects.map(
    (project) => project.id
  )

  /*
   * Get all tickets belonging to these projects.
   *
   * assigned_to is the auth.users UUID of the
   * member currently assigned to the ticket.
   */
  const {
    data: tickets,
    error: ticketsError,
  } = await supabase
    .from('tickets')
    .select(
      'id, project_id, status, priority, assigned_to'
    )
    .in('project_id', projectIds)

  if (ticketsError) throw ticketsError

  /*
   * Prepare statistics for every project.
   */
  const ticketStats = {}
  const memberStats = {}

  projects.forEach((project) => {
    ticketStats[project.id] = {
      ...EMPTY_STATS,
    }

    /*
     * Set is used here so the same person assigned
     * to multiple tickets is counted only once.
     */
    memberStats[project.id] = new Set()
  })

  /*
   * Calculate ticket statistics and unique members
   * working on each project.
   */
  ;(tickets || []).forEach((ticket) => {
    const projectStat =
      ticketStats[ticket.project_id]

    if (!projectStat) return

    projectStat.total += 1

    const status = String(
      ticket.status || ''
    ).toLowerCase()

    const priority = String(
      ticket.priority || ''
    ).toLowerCase()

    if (
      status === 'open' ||
      status === 'available' ||
      status === 'todo' ||
      status === 'to do'
    ) {
      projectStat.open += 1
    }

    if (
      status === 'in progress' ||
      status === 'in_progress' ||
      status === 'progress'
    ) {
      projectStat.inProgress += 1
    }

    if (
      status === 'done' ||
      status === 'completed' ||
      status === 'complete'
    ) {
      projectStat.done += 1
    }

    if (
      priority === 'high' ||
      priority === 'urgent'
    ) {
      projectStat.high += 1
    }

    /*
     * Count the assigned user only when the ticket
     * actually has an assigned_to value.
     *
     * Set automatically prevents duplicate users.
     */
    if (
      ticket.assigned_to &&
      memberStats[ticket.project_id]
    ) {
      memberStats[ticket.project_id].add(
        ticket.assigned_to
      )
    }
  })

  /*
   * Convert each Set into its final number.
   */
  Object.keys(memberStats).forEach((projectId) => {
    memberStats[projectId] =
      memberStats[projectId].size
  })

  return {
    projects,
    ticketStats,
    memberStats,
    workspaceId,
    isOwner: membership.role === 'owner',
  }
}

function Projects() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [openMenu, setOpenMenu] = useState(null)

  const [name, setName] = useState('')
  const [projectKey, setProjectKey] = useState('')
  const [description, setDescription] = useState('')

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [creating, setCreating] = useState(false)
  const [deletingProject, setDeletingProject] =
    useState(null)

  /*
   * Get the currently selected workspace from the
   * workspace query used by the Sidebar.
   */
  const {
    data: workspaces = [],
    isLoading: loadingWorkspaces,
    refetch: refetchWorkspaces,
  } = useQuery({
    queryKey: ['user-workspaces'],
    queryFn: async () => {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) throw userError

      if (!user) {
        throw new Error(
          'Please log in to view workspaces.'
        )
      }

      const {
        data: memberships,
        error: membershipError,
      } = await supabase
        .from('workspace_members')
        .select(
          'workspace_id, role, joined_at'
        )
        .eq('user_id', user.id)
        .order('joined_at', {
          ascending: true,
        })

      if (membershipError) {
        throw membershipError
      }

      if (
        !memberships ||
        memberships.length === 0
      ) {
        localStorage.removeItem(
          'selectedWorkspaceId'
        )

        return []
      }

      const workspaceIds = memberships.map(
        (membership) =>
          membership.workspace_id
      )

      const {
        data: workspaceData,
        error: workspaceError,
      } = await supabase
        .from('workspaces')
        .select(
          'id, name, description'
        )
        .in('id', workspaceIds)

      if (workspaceError) {
        throw workspaceError
      }

      return (workspaceData || []).map(
        (workspace) => {
          const membership =
            memberships.find(
              (item) =>
                item.workspace_id ===
                workspace.id
            )

          return {
            ...workspace,
            role:
              membership?.role || null,
            joined_at:
              membership?.joined_at || null,
          }
        }
      )
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  })

  /*
   * Determine the active workspace.
   */
  const selectedWorkspaceId = useMemo(() => {
    if (!workspaces.length) {
      return null
    }

    const savedWorkspaceId =
      localStorage.getItem(
        'selectedWorkspaceId'
      )

    const savedWorkspace = workspaces.find(
      (workspace) =>
        workspace.id === savedWorkspaceId
    )

    if (savedWorkspace) {
      return savedWorkspace.id
    }

    const firstWorkspace = workspaces[0]

    localStorage.setItem(
      'selectedWorkspaceId',
      firstWorkspace.id
    )

    return firstWorkspace.id
  }, [workspaces])

  const selectedWorkspace = useMemo(() => {
    return (
      workspaces.find(
        (workspace) =>
          workspace.id ===
          selectedWorkspaceId
      ) || null
    )
  }, [
    workspaces,
    selectedWorkspaceId,
  ])

  const isOwner =
    selectedWorkspace?.role === 'owner'

  /*
   * Projects are cached separately for each workspace.
   */
  const {
    data: projectData,
    isLoading: loadingProjects,
    isFetching: fetchingProjects,
    error: projectQueryError,
    refetch: refetchProjects,
  } = useQuery({
    queryKey: [
      'projects',
      selectedWorkspaceId,
    ],
    queryFn: () =>
      fetchProjects(
        selectedWorkspaceId
      ),
    enabled:
      !loadingWorkspaces &&
      !!selectedWorkspaceId,
    staleTime: 60 * 1000,
    gcTime: 30 * 60 * 1000,
  })

  const projects =
    projectData?.projects || []

  const ticketStats =
    projectData?.ticketStats || {}

  const memberStats =
    projectData?.memberStats || {}

  const loading =
    loadingWorkspaces ||
    (loadingProjects && !projectData)

  /*
   * Listen for workspace changes from the Sidebar.
   */
  useEffect(() => {
    async function handleWorkspaceUpdate() {
      setMessage('')
      setError('')

      await refetchWorkspaces()

      await queryClient.invalidateQueries({
        queryKey: ['projects'],
      })
    }

    window.addEventListener(
      'workspacesUpdated',
      handleWorkspaceUpdate
    )

    return () => {
      window.removeEventListener(
        'workspacesUpdated',
        handleWorkspaceUpdate
      )
    }
  }, [
    queryClient,
    refetchWorkspaces,
  ])

  /*
   * Show query errors.
   */
  useEffect(() => {
    if (projectQueryError) {
      setError(
        projectQueryError.message ||
          'Could not load projects.'
      )
    }
  }, [projectQueryError])

  function handleNameChange(value) {
    setName(value)

    const generatedKey = value
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 10)

    setProjectKey(generatedKey)
  }

  async function handleCreateProject(event) {
    event.preventDefault()

    setMessage('')
    setError('')

    if (!isOwner) {
      setError(
        'Only the workspace owner can create projects.'
      )
      return
    }

    const cleanName = name.trim()

    const cleanKey =
      projectKey.trim().toUpperCase()

    const cleanDescription =
      description.trim()

    if (!cleanName) {
      setError(
        'Please enter a project name.'
      )
      return
    }

    if (!/^[A-Z0-9]{2,10}$/.test(cleanKey)) {
      setError(
        'Project key must contain 2–10 uppercase letters or numbers.'
      )
      return
    }

    if (!selectedWorkspaceId) {
      setError(
        'Please select a workspace before creating a project.'
      )
      return
    }

    setCreating(true)

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) throw userError

      if (!user) {
        throw new Error(
          'Please log in before creating a project.'
        )
      }

      const {
        data: membership,
        error: membershipError,
      } = await supabase
        .from('workspace_members')
        .select('role')
        .eq(
          'workspace_id',
          selectedWorkspaceId
        )
        .eq('user_id', user.id)
        .maybeSingle()

      if (membershipError) {
        throw membershipError
      }

      if (membership?.role !== 'owner') {
        throw new Error(
          'Only the workspace owner can create a project.'
        )
      }

      const {
        data,
        error: insertError,
      } = await supabase
        .from('projects')
        .insert({
          workspace_id:
            selectedWorkspaceId,
          name: cleanName,
          project_key: cleanKey,
          description:
            cleanDescription || null,
          created_by: user.id,
        })
        .select()
        .single()

      if (insertError) throw insertError

      /*
       * Update the TanStack Query cache immediately.
       */
      queryClient.setQueryData(
        [
          'projects',
          selectedWorkspaceId,
        ],
        (currentData) => {
          if (!currentData) {
            return {
              projects: [data],
              ticketStats: {
                [data.id]: {
                  ...EMPTY_STATS,
                },
              },
              memberStats: {
                [data.id]: 0,
              },
              workspaceId:
                selectedWorkspaceId,
              isOwner: true,
            }
          }

          return {
            ...currentData,
            projects: [
              data,
              ...currentData.projects,
            ],
            ticketStats: {
              ...currentData.ticketStats,
              [data.id]: {
                ...EMPTY_STATS,
              },
            },
            memberStats: {
              ...currentData.memberStats,
              [data.id]: 0,
            },
          }
        }
      )

      setMessage(
        `Project "${data.name}" created successfully!`
      )

      setName('')
      setProjectKey('')
      setDescription('')
      setShowForm(false)
    } catch (err) {
      console.error(
        'Error creating project:',
        err
      )

      if (err.code === '23505') {
        setError(
          'This project key already exists in your workspace. Choose another key.'
        )
      } else if (err.code === '42501') {
        setError(
          'You do not have permission to create a project in this workspace.'
        )
      } else {
        setError(
          err.message ||
            'Could not create the project.'
        )
      }
    } finally {
      setCreating(false)
    }
  }

  async function handleDeleteProject(
    project
  ) {
    if (!isOwner || deletingProject) return

    setOpenMenu(null)

    const confirmed = window.confirm(
      `Are you sure you want to delete "${project.name}"?\n\nThis action cannot be undone.`
    )

    if (!confirmed) return

    setDeletingProject(project.id)
    setError('')
    setMessage('')

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) throw userError

      if (!user) {
        throw new Error(
          'Please log in to delete projects.'
        )
      }

      const {
        data: membership,
        error: membershipError,
      } = await supabase
        .from('workspace_members')
        .select('role')
        .eq(
          'workspace_id',
          selectedWorkspaceId
        )
        .eq('user_id', user.id)
        .maybeSingle()

      if (membershipError) {
        throw membershipError
      }

      if (membership?.role !== 'owner') {
        throw new Error(
          'Only the workspace owner can delete projects.'
        )
      }

      const {
        error: deleteError,
      } = await supabase
        .from('projects')
        .delete()
        .eq('id', project.id)
        .eq(
          'workspace_id',
          selectedWorkspaceId
        )

      if (deleteError) {
        throw deleteError
      }

      /*
       * Remove the project directly from the cache.
       */
      queryClient.setQueryData(
        [
          'projects',
          selectedWorkspaceId,
        ],
        (currentData) => {
          if (!currentData) {
            return currentData
          }

          const updatedStats = {
            ...currentData.ticketStats,
          }

          const updatedMemberStats = {
            ...currentData.memberStats,
          }

          delete updatedStats[project.id]
          delete updatedMemberStats[project.id]

          return {
            ...currentData,
            projects:
              currentData.projects.filter(
                (item) =>
                  item.id !== project.id
              ),
            ticketStats: updatedStats,
            memberStats: updatedMemberStats,
          }
        }
      )

      setMessage(
        `Project "${project.name}" deleted successfully!`
      )
    } catch (err) {
      console.error(
        'Error deleting project:',
        err
      )

      if (err.code === '23503') {
        setError(
          'This project cannot be deleted because it has related tickets or other records.'
        )
      } else if (err.code === '42501') {
        setError(
          'You do not have permission to delete this project.'
        )
      } else {
        setError(
          err.message ||
            'Could not delete the project.'
        )
      }
    } finally {
      setDeletingProject(null)
    }
  }

  const filteredProjects = useMemo(() => {
    const searchValue = search
      .trim()
      .toLowerCase()

    if (!searchValue) return projects

    return projects.filter((project) => {
      return (
        project.name
          ?.toLowerCase()
          .includes(searchValue) ||
        project.project_key
          ?.toLowerCase()
          .includes(searchValue) ||
        project.description
          ?.toLowerCase()
          .includes(searchValue)
      )
    })
  }, [projects, search])

  return (
    <div
      className="mx-auto max-w-7xl space-y-6 text-slate-900 dark:text-slate-100"
      onClick={() => setOpenMenu(null)}
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Projects
          </h1>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Organize related tickets into projects
            and track their progress.
          </p>
        </div>

        {isOwner && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()

              setShowForm(!showForm)
              setMessage('')
              setError('')
            }}
            disabled={
              !selectedWorkspaceId ||
              loading
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showForm ? (
              <X size={18} />
            ) : (
              <Plus size={18} />
            )}

            {showForm
              ? 'Cancel'
              : 'Create Project'}
          </button>
        )}
      </div>

      {/* Background refresh indicator */}
      {fetchingProjects &&
        !loading &&
        projects.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <LoaderCircle
              size={14}
              className="animate-spin"
            />
            Updating projects...
          </div>
        )}

      {/* Messages */}
      {message && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-300"
        >
          {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Create Project Form */}
      {showForm && isOwner && (
        <div
          onClick={(event) =>
            event.stopPropagation()
          }
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-lg font-semibold">
            Create a new project
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create a project to organize related
            tickets.
          </p>

          <form
            onSubmit={handleCreateProject}
            className="mt-6 space-y-5"
          >
            <div>
              <label
                htmlFor="project-name"
                className="mb-2 block text-sm font-medium"
              >
                Project name{' '}
                <span className="text-red-500">
                  *
                </span>
              </label>

              <input
                id="project-name"
                type="text"
                value={name}
                onChange={(event) =>
                  handleNameChange(
                    event.target.value
                  )
                }
                placeholder="e.g. Restaurant Ordering App"
                maxLength={100}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-blue-900"
              />
            </div>

            <div>
              <label
                htmlFor="project-key"
                className="mb-2 block text-sm font-medium"
              >
                Project key{' '}
                <span className="text-red-500">
                  *
                </span>
              </label>

              <input
                id="project-key"
                type="text"
                value={projectKey}
                onChange={(event) =>
                  setProjectKey(
                    event.target.value
                      .toUpperCase()
                      .replace(
                        /[^A-Z0-9]/g,
                        ''
                      )
                      .slice(0, 10)
                  )
                }
                placeholder="e.g. ROA"
                minLength={2}
                maxLength={10}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm uppercase outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-blue-900"
              />

              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Use 2–10 letters or numbers.
              </p>
            </div>

            <div>
              <label
                htmlFor="project-description"
                className="mb-2 block text-sm font-medium"
              >
                Description
              </label>

              <textarea
                id="project-description"
                value={description}
                onChange={(event) =>
                  setDescription(
                    event.target.value
                  )
                }
                placeholder="What is this project about?"
                rows={3}
                maxLength={1000}
                className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-blue-900"
              />
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() =>
                  setShowForm(false)
                }
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating && (
                  <LoaderCircle
                    size={16}
                    className="animate-spin"
                  />
                )}

                {creating
                  ? 'Creating...'
                  : 'Create Project'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Project List */}
      <section>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">
              All Projects
            </h2>

            {!loading && (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {projects.length}{' '}
                {projects.length === 1
                  ? 'project'
                  : 'projects'}{' '}
                in this workspace
              </p>
            )}
          </div>

          {!loading &&
            projects.length > 0 && (
              <div className="relative w-full sm:w-72">
                <Search
                  size={17}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(event) =>
                    setSearch(
                      event.target.value
                    )
                  }
                  placeholder="Search projects..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-blue-900"
                />
              </div>
            )}
        </div>

        {/* Initial Loading */}
        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900">
            <LoaderCircle
              size={24}
              className="animate-spin text-blue-600"
            />

            <span className="ml-3 text-sm text-slate-500 dark:text-slate-400">
              Loading projects...
            </span>
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <FolderKanban size={28} />
            </div>

            <h3 className="mt-4 text-base font-semibold">
              No projects yet
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              {isOwner
                ? "Create your first project to start organizing your team's work."
                : 'There are no projects in this workspace yet.'}
            </p>

            {isOwner &&
              selectedWorkspaceId && (
                <button
                  type="button"
                  onClick={() =>
                    setShowForm(true)
                  }
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                  <Plus size={18} />
                  Create your first project
                </button>
              )}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <Search
              size={28}
              className="mx-auto text-slate-400"
            />

            <h3 className="mt-4 text-base font-semibold">
              No projects found
            </h3>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Try a different project name or key.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredProjects.map(
              (project) => {
                const stats =
                  ticketStats[
                    project.id
                  ] || EMPTY_STATS

                const workingMembers =
                  memberStats[project.id] || 0

                const progress =
                  stats.total > 0
                    ? Math.round(
                        (stats.done /
                          stats.total) *
                          100
                      )
                    : 0

                return (
                  <article
                    key={project.id}
                    onClick={() =>
                      navigate(
                        `/projects/${project.id}`
                      )
                    }
                    className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800"
                  >
                    {/* Top */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                        <FolderKanban
                          size={22}
                        />
                      </div>

                      <div
                        className="relative"
                        onClick={(event) =>
                          event.stopPropagation()
                        }
                      >
                        <button
                          type="button"
                          title="Project actions"
                          onClick={() =>
                            setOpenMenu(
                              openMenu ===
                                project.id
                                ? null
                                : project.id
                            )
                          }
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <MoreVertical
                            size={18}
                          />
                        </button>

                        {openMenu ===
                          project.id && (
                          <div className="absolute right-0 top-10 z-20 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenu(
                                  null
                                )

                                navigate(
                                  `/projects/${project.id}`
                                )
                              }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <ExternalLink
                                size={15}
                              />
                              Open Project
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenu(
                                  null
                                )

                                navigate(
                                  `/tickets?project=${encodeURIComponent(
                                    project.id
                                  )}`
                                )
                              }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Ticket
                                size={15}
                              />
                              View Tickets
                            </button>

                            {isOwner && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenu(
                                      null
                                    )

                                    navigate(
                                      `/projects/${project.id}?edit=true`
                                    )
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Pencil
                                    size={15}
                                  />
                                  Edit Project
                                </button>

                                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteProject(
                                      project
                                    )
                                  }
                                  disabled={
                                    deletingProject !==
                                    null
                                  }
                                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                >
                                  <Trash2
                                    size={15}
                                  />
                                  Delete Project
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Project name */}
                    <div className="mt-4 flex items-center gap-2">
                      <h3 className="text-base font-semibold">
                        {project.name}
                      </h3>

                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {project.project_key}
                      </span>
                    </div>

                    <p className="mt-2 min-h-10 text-sm leading-5 text-slate-500 dark:text-slate-400">
                      {project.description ||
                        'No description provided.'}
                    </p>

                    {/* Project statistics */}
                    <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Ticket size={14} />
                          Tickets
                        </div>

                        <p className="mt-1 text-lg font-semibold">
                          {stats.total}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Users size={14} />
                          Members
                        </div>

                        <p className="mt-1 text-lg font-semibold">
                          {workingMembers}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Clock3 size={14} />
                          Progress
                        </div>

                        <p className="mt-1 text-lg font-semibold">
                          {progress}%
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <CheckCircle2 size={14} />
                          Done
                        </div>

                        <p className="mt-1 text-lg font-semibold">
                          {stats.done}
                        </p>
                      </div>
                    </div>

                    {/* Progress */}
                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          Completion
                        </span>

                        <span>
                          {progress}%
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all"
                          style={{
                            width: `${progress}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Breakdown */}
                    <div className="mt-4 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        Open {stats.open}
                      </span>

                      <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        In Progress{' '}
                        {stats.inProgress}
                      </span>

                      <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        High {stats.high}
                      </span>
                    </div>

                    {/* Footer */}
                    <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Created{' '}
                        {new Date(
                          project.created_at
                        ).toLocaleDateString()}
                      </span>

                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()

                          navigate(
                            `/projects/${project.id}`
                          )
                        }}
                        className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-600 transition hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-400 dark:hover:bg-blue-950/70"
                      >
                        Open Project
                      </button>
                    </div>
                  </article>
                )
              }
            )}
          </div>
        )}
      </section>
    </div>
  )
}

export default Projects