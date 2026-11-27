
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  useSearchParams,
} from 'react-router-dom'
import {
  Ticket,
  Plus,
  Pencil,
  Trash2,
  X,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
  UserRound,
  ChevronDown,
  Search,
  Check,
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

const PRIORITIES = ['High', 'Medium', 'Low']

const STATUSES = [
  'To Do',
  'In Progress',
  'In Review',
  'Completed',
  'Cancelled',
]

const TASK_TYPES = ['Frontend', 'Backend']

const MAX_VISIBLE_EMPLOYEES = 8

/*
 * REUSABLE TABLE FILTER DROPDOWN
 *
 * Used for:
 * Task Type
 * Priority
 * Status
 *
 * This keeps the same visual style as the
 * Assign To employee filter.
 */
function TableFilterDropdown({
  label,
  value,
  options,
  onChange,
  allLabel = 'All',
  width = 'auto',
}) {
  const [open, setOpen] = useState(false)
  const dropdownRef = useRef(null)

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(
          event.target
        )
      ) {
        setOpen(false)
      }
    }

    document.addEventListener(
      'mousedown',
      handleOutsideClick
    )

    return () => {
      document.removeEventListener(
        'mousedown',
        handleOutsideClick
      )
    }
  }, [])

  const selectedOption =
    value === 'all'
      ? allLabel
      : options.find(
          (option) =>
            option.value === value
        )?.label || allLabel

  const isActive = value !== 'all'

  return (
    <div
      ref={dropdownRef}
      className="relative"
    >
      <button
        type="button"
        onClick={() =>
          setOpen((current) => !current)
        }
        className={`inline-flex items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-[10px] font-semibold normal-case tracking-normal outline-none transition dark:bg-slate-900 ${
          width
        } ${
          isActive
            ? 'border-blue-300 text-blue-700 dark:border-blue-700 dark:text-blue-300'
            : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
        }`}
      >
        <span className="max-w-[105px] truncate">
          {selectedOption}
        </span>

        <ChevronDown
          className={`h-3 w-3 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-40 mt-2 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="max-h-64 overflow-y-auto p-1">
            <button
              type="button"
              onClick={() => {
                onChange('all')
                setOpen(false)
              }}
              className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800 ${
                value === 'all'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              <span>{allLabel}</span>

              {value === 'all' && (
                <Check className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            {options.map((option) => {
              const selected =
                value === option.value

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    onChange(
                      option.value
                    )
                    setOpen(false)
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800 ${
                    selected
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>
                    {option.label}
                  </span>

                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function Tickets() {
  const [searchParams, setSearchParams] =
    useSearchParams()

  const [workspace, setWorkspace] = useState(null)
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])
  const [tickets, setTickets] = useState([])
  const [currentUser, setCurrentUser] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [creatingProject, setCreatingProject] = useState(false)
  const [updatingTicket, setUpdatingTicket] =
    useState(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [projectModalOpen, setProjectModalOpen] =
    useState(false)

  const [editingTicket, setEditingTicket] =
    useState(null)
  const [selectedProject, setSelectedProject] =
    useState(null)

  const [projectDropdownOpen, setProjectDropdownOpen] =
    useState(false)

  const [assigneeFilterOpen, setAssigneeFilterOpen] =
    useState(false)

  const [
    assigneeFilterSearch,
    setAssigneeFilterSearch,
  ] = useState('')

  const [
    expandedDescriptionId,
    setExpandedDescriptionId,
  ] = useState(null)

  const projectDropdownRef = useRef(null)
  const assigneeFilterRef = useRef(null)
  const descriptionContainerRef = useRef(null)

  /*
   * Keeps the dashboard URL project parameter
   * available until projects have loaded.
   */
  const initialProjectParamRef = useRef(
    searchParams.get('project')
  )

  /*
   * Prevents URL filters from being applied
   * repeatedly after we remove them from the URL.
   */
  const initialUrlFiltersAppliedRef = useRef(false)

  const [assigneeSearch, setAssigneeSearch] =
    useState('')
  const [showAssignees, setShowAssignees] =
    useState(false)

  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'Medium',
    task_type: 'Frontend',
    assigned_to: '',
    due_date: '',
  })

  const [projectForm, setProjectForm] = useState({
    name: '',
    project_key: '',
    description: '',
  })

  const [filters, setFilters] = useState({
    assigned_to: 'all',
    priority: 'all',
    status: 'all',
    task_type: 'all',
    due: 'all',
    sort_by: 'default',
  })

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [projectError, setProjectError] =
    useState('')

  function formatDate(value) {
    if (!value) return '—'

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return '—'
    }

    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  async function loadTickets(showRefresh = false) {
    if (showRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setError('')

    try {
      const {
        data: userData,
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) throw userError

      const user = userData.user

      if (!user) {
        throw new Error(
          'Please log in to view tickets.'
        )
      }

      setCurrentUser(user)

      const {
        data: memberships,
        error: membershipError,
      } = await supabase
        .from('workspace_members')
        .select('workspace_id, role')
        .eq('user_id', user.id)

      if (membershipError) {
        throw membershipError
      }

      if (
        !memberships ||
        memberships.length === 0
      ) {
        setWorkspace(null)
        setProjects([])
        setMembers([])
        setTickets([])

        throw new Error(
          'You have not joined a workspace yet.'
        )
      }

      let workspaceId = localStorage.getItem(
        'selectedWorkspaceId'
      )

      let currentMembership =
        memberships.find(
          (item) =>
            item.workspace_id ===
            workspaceId
        )

      if (!currentMembership) {
        currentMembership = memberships[0]

        workspaceId =
          currentMembership.workspace_id

        localStorage.setItem(
          'selectedWorkspaceId',
          workspaceId
        )
      }

      const {
        data: workspaceData,
        error: workspaceError,
      } = await supabase
        .from('workspaces')
        .select('id, name')
        .eq('id', workspaceId)
        .single()

      if (workspaceError) {
        throw workspaceError
      }

      setWorkspace(workspaceData)

      setIsAdmin(
        ['owner', 'admin'].includes(
          currentMembership.role
        )
      )

      const {
        data: projectData,
        error: projectError,
      } = await supabase
        .from('projects')
        .select(
          'id, name, project_key, description'
        )
        .eq('workspace_id', workspaceId)
        .order('created_at', {
          ascending: true,
        })

      if (projectError) throw projectError

      const loadedProjects =
        projectData || []

      setProjects(loadedProjects)

      if (loadedProjects.length > 0) {
        setSelectedProject((previous) => {
          if (
            previous &&
            loadedProjects.some(
              (project) =>
                project.id ===
                previous.id
            )
          ) {
            return previous
          }

          /*
           * If the dashboard sent a project
           * filter, select that project first.
           */
          const dashboardProject =
            initialProjectParamRef.current

          if (dashboardProject) {
            const matchingProject =
              loadedProjects.find(
                (project) =>
                  project.id ===
                  dashboardProject
              )

            if (matchingProject) {
              return matchingProject
            }
          }

          return loadedProjects[0]
        })
      } else {
        setSelectedProject(null)
      }

      const {
        data: membershipData,
        error: membersError,
      } = await supabase
        .from('workspace_members')
        .select('user_id, role')
        .eq('workspace_id', workspaceId)

      if (membersError) throw membersError

      const userIds = (
        membershipData || []
      ).map((item) => item.user_id)

      let profileMap = new Map()

      if (userIds.length > 0) {
        const {
          data: profiles,
          error: profilesError,
        } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds)

        if (profilesError) {
          throw profilesError
        }

        profileMap = new Map(
          (profiles || []).map(
            (profile) => [
              profile.id,
              profile,
            ]
          )
        )
      }

      const memberList = (
        membershipData || []
      ).map((member) => ({
        ...member,
        full_name:
          profileMap.get(
            member.user_id
          )?.full_name ||
          'Unnamed member',
      }))

      setMembers(memberList)

      const projectIds =
        loadedProjects.map(
          (project) => project.id
        )

      if (projectIds.length === 0) {
        setTickets([])
        return
      }

      const {
        data: ticketData,
        error: ticketError,
      } = await supabase
        .from('tickets')
        .select('*')
        .in('project_id', projectIds)
        .order('ticket_number', {
          ascending: true,
        })

      if (ticketError) throw ticketError

      setTickets(ticketData || [])
    } catch (err) {
      setError(
        err.message ||
          'Could not load tickets.'
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadTickets()

    function handleWorkspaceChange() {
      loadTickets()
    }

    window.addEventListener(
      'workspacesUpdated',
      handleWorkspaceChange
    )

    return () => {
      window.removeEventListener(
        'workspacesUpdated',
        handleWorkspaceChange
      )
    }
  }, [])

  /*
   * APPLY DASHBOARD URL FILTERS ONCE
   *
   * Important:
   * Dashboard links can still send filters through
   * the URL.
   *
   * Example:
   * /tickets?status=Completed
   *
   * Once those filters are applied, we remove the
   * query parameters from the URL.
   *
   * Therefore:
   * - Dashboard navigation -> filters work
   * - Refresh /tickets -> normal tickets page
   */
  useEffect(() => {
    if (initialUrlFiltersAppliedRef.current) {
      return
    }

    const statusParam =
      searchParams.get('status')

    const dueParam =
      searchParams.get('due')

    const assignedToParam =
      searchParams.get('assigned_to')

    const priorityParam =
      searchParams.get('priority')

    const taskTypeParam =
      searchParams.get('task_type')

    const projectParam =
      searchParams.get('project')

    const hasUrlFilters =
      statusParam ||
      dueParam ||
      assignedToParam ||
      priorityParam ||
      taskTypeParam ||
      projectParam

    if (!hasUrlFilters) {
      initialUrlFiltersAppliedRef.current =
        true

      return
    }

    setFilters((previous) => ({
      ...previous,
      status: statusParam || 'all',
      due: dueParam || 'all',
      assigned_to:
        assignedToParam || 'all',
      priority:
        priorityParam || 'all',
      task_type:
        taskTypeParam?.toLowerCase() ||
        'all',
    }))

    /*
     * Remove the query parameters after
     * applying them.
     *
     * replace: true prevents an extra browser
     * history entry.
     */
    setSearchParams({}, { replace: true })

    initialUrlFiltersAppliedRef.current =
      true
  }, [
    searchParams,
    setSearchParams,
  ])

  /*
   * Select dashboard project after projects
   * have loaded.
   */
  useEffect(() => {
    const projectParam =
      initialProjectParamRef.current

    if (
      !projectParam ||
      projects.length === 0
    ) {
      return
    }

    const urlProject = projects.find(
      (project) =>
        project.id === projectParam
    )

    if (urlProject) {
      setSelectedProject(urlProject)
    }

    initialProjectParamRef.current = null
  }, [projects])

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        projectDropdownRef.current &&
        !projectDropdownRef.current.contains(
          event.target
        )
      ) {
        setProjectDropdownOpen(false)
      }

      if (
        assigneeFilterRef.current &&
        !assigneeFilterRef.current.contains(
          event.target
        )
      ) {
        setAssigneeFilterOpen(false)
      }

      if (
        descriptionContainerRef.current &&
        !descriptionContainerRef.current.contains(
          event.target
        )
      ) {
        setExpandedDescriptionId(null)
      }
    }

    document.addEventListener(
      'mousedown',
      handleOutsideClick
    )

    return () => {
      document.removeEventListener(
        'mousedown',
        handleOutsideClick
      )
    }
  }, [])

  useEffect(() => {
    setExpandedDescriptionId(null)
  }, [selectedProject?.id])

  function getMemberName(userId) {
    if (!userId) return 'Unassigned'

    return (
      members.find(
        (member) =>
          member.user_id === userId
      )?.full_name ||
      'Unknown member'
    )
  }

  function getTaskType(ticket) {
    const type =
      ticket.task_type ||
      ticket.type ||
      ticket.taskType ||
      'Frontend'

    return type.toLowerCase() === 'backend'
      ? 'Backend'
      : 'Frontend'
  }

  function taskTypeStyle(type) {
    if (type === 'Backend') {
      return 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
    }

    return 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
  }

  function openAddModal(project) {
    if (!isAdmin) return

    setEditingTicket(null)
    setSelectedProject(project)

    setForm({
      title: '',
      description: '',
      priority: 'Medium',
      task_type: 'Frontend',
      assigned_to: '',
      due_date: '',
    })

    setAssigneeSearch('')
    setError('')
    setMessage('')
    setShowAssignees(false)
    setModalOpen(true)
  }

  function openEditModal(
    ticket,
    project
  ) {
    if (!isAdmin) return

    setEditingTicket(ticket)
    setSelectedProject(project)

    setForm({
      title: ticket.title || '',
      description:
        ticket.description || '',
      priority:
        ticket.priority || 'Medium',
      task_type:
        getTaskType(ticket),
      assigned_to:
        ticket.assigned_to || '',
      due_date:
        ticket.due_date || '',
    })

    setAssigneeSearch(
      getMemberName(
        ticket.assigned_to
      )
    )

    setError('')
    setMessage('')
    setShowAssignees(false)
    setModalOpen(true)
  }

  function closeModal() {
    if (saving) return

    setModalOpen(false)
    setEditingTicket(null)
    setSelectedProject(null)
    setShowAssignees(false)
  }

  function openProjectModal() {
    if (!isAdmin) return

    setProjectDropdownOpen(false)

    setProjectForm({
      name: '',
      project_key: '',
      description: '',
    })

    setProjectError('')
    setMessage('')
    setError('')
    setProjectModalOpen(true)
  }

  function closeProjectModal() {
    if (creatingProject) return

    setProjectModalOpen(false)

    setProjectForm({
      name: '',
      project_key: '',
      description: '',
    })

    setProjectError('')
  }

  async function handleCreateProject(
    event
  ) {
    event.preventDefault()

    setProjectError('')
    setError('')
    setMessage('')

    if (!isAdmin) {
      setProjectError(
        'Only the workspace owner can create projects.'
      )
      return
    }

    const cleanName =
      projectForm.name.trim()

    const cleanKey =
      projectForm.project_key
        .trim()
        .toUpperCase()

    const cleanDescription =
      projectForm.description.trim()

    if (!cleanName) {
      setProjectError(
        'Please enter a project name.'
      )
      return
    }

    if (
      !/^[A-Z0-9]{2,10}$/.test(
        cleanKey
      )
    ) {
      setProjectError(
        'Project key must contain 2–10 uppercase letters or numbers.'
      )
      return
    }

    if (!workspace?.id) {
      setProjectError(
        'Please select a workspace before creating a project.'
      )
      return
    }

    setCreatingProject(true)

    try {
      const {
        data: userData,
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) throw userError

      const user = userData.user

      if (!user) {
        throw new Error(
          'Please log in before creating a project.'
        )
      }

      const workspaceId =
        workspace.id

      const {
        data: membership,
        error: membershipError,
      } = await supabase
        .from('workspace_members')
        .select('role')
        .eq(
          'workspace_id',
          workspaceId
        )
        .eq('user_id', user.id)
        .maybeSingle()

      if (membershipError) {
        throw membershipError
      }

      if (
        membership?.role !== 'owner'
      ) {
        setIsAdmin(false)

        throw new Error(
          'Only the workspace owner can create projects.'
        )
      }

      const currentWorkspaceId =
        localStorage.getItem(
          'selectedWorkspaceId'
        )

      if (
        currentWorkspaceId &&
        currentWorkspaceId !==
          workspaceId
      ) {
        throw new Error(
          'Your selected workspace has changed. Please try again.'
        )
      }

      const {
        data: newProject,
        error: insertError,
      } = await supabase
        .from('projects')
        .insert({
          workspace_id:
            workspaceId,
          name: cleanName,
          project_key: cleanKey,
          description:
            cleanDescription || null,
          created_by: user.id,
        })
        .select(
          'id, name, project_key, description'
        )
        .single()

      if (insertError) {
        throw insertError
      }

      setProjects((previous) => [
        ...previous,
        newProject,
      ])

      setSelectedProject(
        newProject
      )

      setProjectModalOpen(false)

      setProjectForm({
        name: '',
        project_key: '',
        description: '',
      })

      setProjectError('')

      setMessage(
        `Project "${newProject.name}" created successfully!`
      )

      await loadTickets(true)
    } catch (err) {
      console.error(
        'Error creating project:',
        err
      )

      if (err.code === '23505') {
        setProjectError(
          'This project key already exists in your workspace. Choose another key.'
        )
      } else if (
        err.code === '42501'
      ) {
        setProjectError(
          'You do not have permission to create a project in this workspace.'
        )
      } else {
        setProjectError(
          err.message ||
            'Could not create the project.'
        )
      }
    } finally {
      setCreatingProject(false)
    }
  }

  async function handleSaveTicket(
    event
  ) {
    event.preventDefault()

    if (
      !isAdmin ||
      !selectedProject
    ) {
      return
    }

    if (!form.title.trim()) {
      setError(
        'Please enter a ticket name.'
      )
      return
    }

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const now =
        new Date().toISOString()

      if (editingTicket) {
        const assignmentChanged =
          editingTicket.assigned_to !==
          (form.assigned_to || null)

        const updateData = {
          title: form.title.trim(),
          description:
            form.description.trim() ||
            null,
          priority:
            form.priority,
          task_type:
            form.task_type.toLowerCase(),
          assigned_to:
            form.assigned_to || null,
          assigned_at:
            form.assigned_to
              ? assignmentChanged
                ? now
                : editingTicket.assigned_at
              : null,
          due_date:
            form.due_date || null,
        }

        const {
          error: updateError,
        } = await supabase
          .from('tickets')
          .update(updateData)
          .eq(
            'id',
            editingTicket.id
          )

        if (updateError) {
          throw updateError
        }

        setMessage(
          'Ticket updated successfully.'
        )
      } else {
        const {
          data: ticketNumber,
          error: numberError,
        } = await supabase.rpc(
          'get_next_ticket_number',
          {
            p_project_id:
              selectedProject.id,
          }
        )

        if (numberError) {
          throw numberError
        }

        const {
          error: insertError,
        } = await supabase
          .from('tickets')
          .insert({
            project_id:
              selectedProject.id,
            title:
              form.title.trim(),
            description:
              form.description.trim() ||
              null,
            ticket_number:
              ticketNumber,
            priority:
              form.priority,
            task_type:
              form.task_type.toLowerCase(),
            status: 'To Do',
            created_by:
              currentUser.id,
            assigned_to:
              form.assigned_to || null,
            assigned_at:
              form.assigned_to
                ? now
                : null,
            due_date:
              form.due_date || null,
          })

        if (insertError) {
          throw insertError
        }

        setMessage(
          'Ticket created successfully.'
        )
      }

      setModalOpen(false)
      setEditingTicket(null)

      await loadTickets(true)
    } catch (err) {
      setError(
        err.message ||
          'Could not save the ticket.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteTicket() {
    if (
      !isAdmin ||
      !editingTicket
    ) {
      return
    }

    const confirmed =
      window.confirm(
        'Are you sure you want to delete this ticket? This action cannot be undone.'
      )

    if (!confirmed) return

    setSaving(true)
    setError('')

    try {
      const {
        error: deleteError,
      } = await supabase
        .from('tickets')
        .delete()
        .eq(
          'id',
          editingTicket.id
        )

      if (deleteError) {
        throw deleteError
      }

      setModalOpen(false)
      setEditingTicket(null)

      setMessage(
        'Ticket deleted successfully.'
      )

      await loadTickets(true)
    } catch (err) {
      setError(
        err.message ||
          'Could not delete the ticket.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function handlePriorityChange(
    ticket,
    priority
  ) {
    if (!isAdmin) return

    setUpdatingTicket(ticket.id)
    setError('')
    setMessage('')

    try {
      const {
        error: updateError,
      } = await supabase
        .from('tickets')
        .update({ priority })
        .eq('id', ticket.id)

      if (updateError) {
        throw updateError
      }

      setTickets((previous) =>
        previous.map((item) =>
          item.id === ticket.id
            ? {
                ...item,
                priority,
              }
            : item
        )
      )
    } catch (err) {
      setError(
        err.message ||
          'Could not update priority.'
      )
    } finally {
      setUpdatingTicket(null)
    }
  }

  async function handleStatusChange(
    ticket,
    status
  ) {
    setUpdatingTicket(ticket.id)
    setError('')
    setMessage('')

    try {
      const completedAt =
        status === 'Completed'
          ? new Date().toISOString()
          : null

      const {
        error: updateError,
      } = await supabase
        .from('tickets')
        .update({
          status,
          completed_at:
            completedAt,
        })
        .eq('id', ticket.id)

      if (updateError) {
        throw updateError
      }

      setTickets((previous) =>
        previous.map((item) =>
          item.id === ticket.id
            ? {
                ...item,
                status,
                completed_at:
                  completedAt,
              }
            : item
        )
      )
    } catch (err) {
      setError(
        err.message ||
          'Could not update ticket status.'
      )
    } finally {
      setUpdatingTicket(null)
    }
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

  const filteredAssignees =
    members.filter((member) =>
      member.full_name
        .toLowerCase()
        .includes(
          assigneeSearch.toLowerCase()
        )
    )

  const filteredEmployeeOptions =
    members.filter((member) =>
      member.full_name
        .toLowerCase()
        .includes(
          assigneeFilterSearch
            .trim()
            .toLowerCase()
        )
    )

  const visibleEmployeeOptions =
    filteredEmployeeOptions.slice(
      0,
      MAX_VISIBLE_EMPLOYEES
    )

  const selectedEmployeeName =
    filters.assigned_to === 'all'
      ? 'All employees'
      : filters.assigned_to ===
        'unassigned'
      ? 'Unassigned'
      : getMemberName(
          filters.assigned_to
        )

  const selectedProjectTickets =
    useMemo(() => {
      if (!selectedProject) {
        return []
      }

      let result = tickets.filter(
        (ticket) =>
          ticket.project_id ===
          selectedProject.id
      )

      if (
        filters.assigned_to !==
        'all'
      ) {
        if (
          filters.assigned_to ===
          'unassigned'
        ) {
          result = result.filter(
            (ticket) =>
              !ticket.assigned_to
          )
        } else {
          result = result.filter(
            (ticket) =>
              ticket.assigned_to ===
              filters.assigned_to
          )
        }
      }

      if (
        filters.priority !==
        'all'
      ) {
        result = result.filter(
          (ticket) =>
            ticket.priority ===
            filters.priority
        )
      }

      if (
        filters.status !==
        'all'
      ) {
        if (
          filters.status ===
          'open'
        ) {
          result = result.filter(
            (ticket) =>
              [
                'To Do',
                'In Progress',
                'In Review',
              ].includes(
                ticket.status
              )
          )
        } else {
          result = result.filter(
            (ticket) =>
              ticket.status ===
              filters.status
          )
        }
      }

      if (
        filters.task_type !==
        'all'
      ) {
        result = result.filter(
          (ticket) =>
            getTaskType(
              ticket
            ).toLowerCase() ===
            filters.task_type.toLowerCase()
        )
      }

      if (
        filters.due !==
        'all'
      ) {
        const today = new Date()

        today.setHours(
          0,
          0,
          0,
          0
        )

        const weekEnd =
          new Date(today)

        weekEnd.setDate(
          weekEnd.getDate() +
            7
        )

        result = result.filter(
          (ticket) => {
            if (
              !ticket.due_date ||
              [
                'Completed',
                'Cancelled',
              ].includes(
                ticket.status
              )
            ) {
              return false
            }

            const dueDate =
              new Date(
                ticket.due_date
              )

            dueDate.setHours(
              0,
              0,
              0,
              0
            )

            if (
              filters.due ===
              'overdue'
            ) {
              return (
                dueDate < today
              )
            }

            if (
              filters.due ===
              'week'
            ) {
              return (
                dueDate >=
                  today &&
                dueDate <=
                  weekEnd
              )
            }

            return true
          }
        )
      }

      if (
        filters.sort_by ===
        'employee'
      ) {
        result.sort((a, b) =>
          getMemberName(
            a.assigned_to
          ).localeCompare(
            getMemberName(
              b.assigned_to
            )
          )
        )
      }

      if (
        filters.sort_by ===
        'priority'
      ) {
        const priorityOrder =
          {
            High: 1,
            Medium: 2,
            Low: 3,
          }

        result.sort(
          (a, b) =>
            priorityOrder[
              a.priority
            ] -
            priorityOrder[
              b.priority
            ]
        )
      }

      if (
        filters.sort_by ===
        'status'
      ) {
        const statusOrder =
          {
            'To Do': 1,
            'In Progress': 2,
            'In Review': 3,
            Completed: 4,
            Cancelled: 5,
          }

        result.sort(
          (a, b) =>
            statusOrder[
              a.status
            ] -
            statusOrder[
              b.status
            ]
        )
      }

      if (
        filters.sort_by ===
        'task_type'
      ) {
        result.sort((a, b) =>
          getTaskType(
            a
          ).localeCompare(
            getTaskType(b)
          )
        )
      }

      if (
        filters.sort_by ===
        'newest'
      ) {
        result.sort(
          (a, b) =>
            new Date(
              b.created_at
            ) -
            new Date(
              a.created_at
            )
        )
      }

      if (
        filters.sort_by ===
        'oldest'
      ) {
        result.sort(
          (a, b) =>
            new Date(
              a.created_at
            ) -
            new Date(
              b.created_at
            )
        )
      }

      return result
    }, [
      tickets,
      selectedProject,
      filters,
      members,
    ])

  function toggleDescription(
    ticketId
  ) {
    setExpandedDescriptionId(
      (current) =>
        current === ticketId
          ? null
          : ticketId
    )
  }

  if (loading) {
    return (
      <div className="flex items-center gap-3 p-6 text-slate-600 dark:text-slate-300">
        <LoaderCircle className="h-5 w-5 animate-spin" />
        Loading tickets...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
            <Ticket className="h-6 w-6" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
              Tickets
            </h1>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Manage tickets across{' '}
              {workspace?.name ||
                'your workspace'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            loadTickets(true)
          }
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw
            className={`h-4 w-4 ${
              refreshing
                ? 'animate-spin'
                : ''
            }`}
          />
          Refresh
        </button>
      </div>

      {/* ERROR */}
      {error && !modalOpen && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* SUCCESS MESSAGE */}
      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-900 dark:bg-green-950/30 dark:text-green-300">
          {message}
        </div>
      )}

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <Ticket className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />

          <h3 className="mt-3 font-semibold text-slate-700 dark:text-slate-200">
            No projects found
          </h3>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create a project first
            to start adding
            tickets.
          </p>

          {isAdmin && (
            <button
              type="button"
              onClick={
                openProjectModal
              }
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Project
            </button>
          )}
        </div>
      ) : (
        <>
          {/* PROJECT SELECTOR */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div
                ref={
                  projectDropdownRef
                }
                className="relative"
              >
                <button
                  type="button"
                  onClick={() =>
                    setProjectDropdownOpen(
                      (current) =>
                        !current
                    )
                  }
                  className="inline-flex min-w-[220px] items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span className="truncate">
                    {selectedProject?.name ||
                      'Select project'}
                  </span>

                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      projectDropdownOpen
                        ? 'rotate-180'
                        : ''
                    }`}
                  />
                </button>

                {projectDropdownOpen && (
                  <div className="absolute left-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="max-h-72 overflow-y-auto py-1">
                      {projects.map(
                        (project) => {
                          const selected =
                            project.id ===
                            selectedProject?.id

                          return (
                            <button
                              key={
                                project.id
                              }
                              type="button"
                              onClick={() => {
                                setSelectedProject(
                                  project
                                )
                                setProjectDropdownOpen(
                                  false
                                )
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
                                  {
                                    project.name
                                  }
                                </div>

                                <div className="mt-0.5 text-xs text-slate-400">
                                  {
                                    project.project_key
                                  }
                                </div>
                              </div>

                              {selected && (
                                <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                              )}
                            </button>
                          )
                        }
                      )}

                      {isAdmin && (
                        <div className="border-t border-slate-200 p-2 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={
                              openProjectModal
                            }
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/20"
                          >
                            <Plus className="h-4 w-4" />
                            Add Project
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {isAdmin &&
              selectedProject && (
                <button
                  type="button"
                  onClick={() =>
                    openAddModal(
                      selectedProject
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Add Ticket
                </button>
              )}
          </div>

          {/* SELECTED PROJECT */}
          {selectedProject && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-800 dark:text-white">
                      {
                        selectedProject.name
                      }
                    </h2>

                    <span className="rounded-md bg-slate-200 px-2 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {
                        selectedProject.project_key
                      }
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {
                      selectedProjectTickets.length
                    }{' '}
                    {selectedProjectTickets.length ===
                    1
                      ? 'ticket'
                      : 'tickets'}
                  </p>
                </div>
              </div>

              {selectedProjectTickets.length ===
              0 ? (
                <div className="px-5 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No tickets match the
                  selected filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1450px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3">
                          Sr. No.
                        </th>

                        {/* TASK TYPE FILTER */}
                        <th className="px-4 py-3">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <span>
                              Ticket Name
                            </span>

                            <TableFilterDropdown
                              value={
                                filters.task_type
                              }
                              options={[
                                {
                                  value:
                                    'frontend',
                                  label:
                                    'Frontend',
                                },
                                {
                                  value:
                                    'backend',
                                  label:
                                    'Backend',
                                },
                              ]}
                              allLabel="All types"
                              onChange={(
                                value
                              ) =>
                                setFilters(
                                  (
                                    previous
                                  ) => ({
                                    ...previous,
                                    task_type:
                                      value,
                                  })
                                )
                              }
                            />
                          </div>
                        </th>

                        <th className="px-4 py-3">
                          Task Details
                        </th>

                        {/* PRIORITY FILTER */}
                        <th className="px-4 py-3">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <span>
                              Priority
                            </span>

                            <TableFilterDropdown
                              value={
                                filters.priority
                              }
                              options={PRIORITIES.map(
                                (
                                  priority
                                ) => ({
                                  value:
                                    priority,
                                  label:
                                    priority,
                                })
                              )}
                              allLabel="All"
                              onChange={(
                                value
                              ) =>
                                setFilters(
                                  (
                                    previous
                                  ) => ({
                                    ...previous,
                                    priority:
                                      value,
                                  })
                                )
                              }
                            />
                          </div>
                        </th>

                        {/* ASSIGN TO FILTER */}
                        <th className="px-4 py-3">
                          <div
                            ref={
                              assigneeFilterRef
                            }
                            className="relative"
                          >
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <span>
                                Assign To
                              </span>

                              <button
                                type="button"
                                onClick={() => {
                                  setAssigneeFilterOpen(
                                    (
                                      current
                                    ) =>
                                      !current
                                  )

                                  setAssigneeFilterSearch(
                                    ''
                                  )
                                }}
                                className={`inline-flex max-w-[170px] items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-[10px] font-semibold normal-case tracking-normal outline-none transition dark:bg-slate-900 ${
                                  filters.assigned_to !==
                                  'all'
                                    ? 'border-blue-300 text-blue-700 dark:border-blue-700 dark:text-blue-300'
                                    : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
                                }`}
                              >
                                <span className="max-w-[125px] truncate">
                                  {
                                    selectedEmployeeName
                                  }
                                </span>

                                <ChevronDown
                                  className={`h-3 w-3 shrink-0 transition-transform ${
                                    assigneeFilterOpen
                                      ? 'rotate-180'
                                      : ''
                                  }`}
                                />
                              </button>
                            </div>

                            {assigneeFilterOpen && (
                              <div className="absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                                <div className="border-b border-slate-200 p-2 dark:border-slate-700">
                                  <div className="relative">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

                                    <input
                                      type="text"
                                      value={
                                        assigneeFilterSearch
                                      }
                                      onChange={(
                                        event
                                      ) =>
                                        setAssigneeFilterSearch(
                                          event
                                            .target
                                            .value
                                        )
                                      }
                                      placeholder="Search employee..."
                                      autoFocus
                                      className="w-full rounded-md border border-slate-200 bg-white py-2 pl-8 pr-2 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    />
                                  </div>
                                </div>

                                <div className="max-h-64 overflow-y-auto p-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFilters(
                                        (
                                          previous
                                        ) => ({
                                          ...previous,
                                          assigned_to:
                                            'all',
                                        })
                                      )

                                      setAssigneeFilterSearch(
                                        ''
                                      )

                                      setAssigneeFilterOpen(
                                        false
                                      )
                                    }}
                                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800 ${
                                      filters.assigned_to ===
                                      'all'
                                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                        : 'text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    <span>
                                      All employees
                                    </span>

                                    {filters.assigned_to ===
                                      'all' && (
                                      <Check className="h-3.5 w-3.5" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFilters(
                                        (
                                          previous
                                        ) => ({
                                          ...previous,
                                          assigned_to:
                                            'unassigned',
                                        })
                                      )

                                      setAssigneeFilterSearch(
                                        ''
                                      )

                                      setAssigneeFilterOpen(
                                        false
                                      )
                                    }}
                                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800 ${
                                      filters.assigned_to ===
                                      'unassigned'
                                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                        : 'text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    <span>
                                      Unassigned
                                    </span>

                                    {filters.assigned_to ===
                                      'unassigned' && (
                                      <Check className="h-3.5 w-3.5" />
                                    )}
                                  </button>

                                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                                  {visibleEmployeeOptions.map(
                                    (
                                      member
                                    ) => {
                                      const selected =
                                        filters.assigned_to ===
                                        member.user_id

                                      return (
                                        <button
                                          key={
                                            member.user_id
                                          }
                                          type="button"
                                          onClick={() => {
                                            setFilters(
                                              (
                                                previous
                                              ) => ({
                                                ...previous,
                                                assigned_to:
                                                  member.user_id,
                                              })
                                            )

                                            setAssigneeFilterSearch(
                                              ''
                                            )

                                            setAssigneeFilterOpen(
                                              false
                                            )
                                          }}
                                          className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800 ${
                                            selected
                                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                              : 'text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          <div className="flex min-w-0 items-center gap-2">
                                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[10px] font-semibold text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
                                              {member.full_name
                                                .charAt(
                                                  0
                                                )
                                                .toUpperCase()}
                                            </span>

                                            <span className="truncate">
                                              {
                                                member.full_name
                                              }
                                            </span>
                                          </div>

                                          {selected && (
                                            <Check className="h-3.5 w-3.5 shrink-0" />
                                          )}
                                        </button>
                                      )
                                    }
                                  )}

                                  {filteredEmployeeOptions.length ===
                                    0 && (
                                    <p className="px-3 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                                      No employees
                                      found.
                                    </p>
                                  )}

                                  {filteredEmployeeOptions.length >
                                    MAX_VISIBLE_EMPLOYEES && (
                                    <p className="border-t border-slate-100 px-3 py-2 text-center text-[10px] text-slate-400 dark:border-slate-800">
                                      Showing first{' '}
                                      {
                                        MAX_VISIBLE_EMPLOYEES
                                      }{' '}
                                      matches.
                                      Search to
                                      find more.
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </th>

                        <th className="px-4 py-3">
                          Assigned Date
                        </th>

                        <th className="px-4 py-3">
                          Due Date
                        </th>

                        <th className="px-4 py-3">
                          Completion Date
                        </th>

                        {/* STATUS FILTER */}
                        <th className="px-4 py-3">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <span>
                              Status
                            </span>

                            <TableFilterDropdown
                              value={
                                filters.status
                              }
                              options={[
                                {
                                  value:
                                    'open',
                                  label:
                                    'Open',
                                },
                                ...STATUSES.map(
                                  (
                                    status
                                  ) => ({
                                    value:
                                      status,
                                    label:
                                      status,
                                  })
                                ),
                              ]}
                              allLabel="All"
                              onChange={(
                                value
                              ) =>
                                setFilters(
                                  (
                                    previous
                                  ) => ({
                                    ...previous,
                                    status:
                                      value,
                                  })
                                )
                              }
                            />
                          </div>
                        </th>

                        <th className="px-4 py-3">
                          Action
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedProjectTickets.map(
                        (
                          ticket,
                          index
                        ) => {
                          const taskType =
                            getTaskType(
                              ticket
                            )

                          const isDescriptionExpanded =
                            expandedDescriptionId ===
                            ticket.id

                          return (
                            <tr
                              key={
                                ticket.id
                              }
                              className={`transition ${
                                isDescriptionExpanded
                                  ? 'bg-slate-50 dark:bg-slate-800/40'
                                  : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                              }`}
                            >
                              <td className="px-4 py-4 text-slate-500 dark:text-slate-400">
                                {index +
                                  1}
                              </td>

                              <td className="max-w-[220px] px-4 py-4">
                                <div className="font-medium text-slate-800 dark:text-slate-100">
                                  {
                                    ticket.title
                                  }
                                </div>

                                <div className="mt-1.5">
                                  <span
                                    className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${taskTypeStyle(
                                      taskType
                                    )}`}
                                  >
                                    {
                                      taskType
                                    }
                                  </span>
                                </div>
                              </td>

                              <td
                                ref={
                                  isDescriptionExpanded
                                    ? descriptionContainerRef
                                    : null
                                }
                                onClick={() =>
                                  toggleDescription(
                                    ticket.id
                                  )
                                }
                                className={`max-w-[300px] cursor-pointer px-4 py-4 text-slate-600 dark:text-slate-300 ${
                                  isDescriptionExpanded
                                    ? 'whitespace-pre-wrap'
                                    : ''
                                }`}
                                title={
                                  isDescriptionExpanded
                                    ? ''
                                    : 'Click to expand'
                                }
                              >
                                <p
                                  className={
                                    isDescriptionExpanded
                                      ? 'break-words'
                                      : 'line-clamp-2 break-words'
                                  }
                                >
                                  {ticket.description ||
                                    '—'}
                                </p>
                              </td>

                              <td className="px-4 py-4">
                                <div className="relative inline-flex items-center">
                                  <select
                                    value={
                                      ticket.priority
                                    }
                                    disabled={
                                      !isAdmin ||
                                      updatingTicket ===
                                        ticket.id
                                    }
                                    onChange={(
                                      event
                                    ) =>
                                      handlePriorityChange(
                                        ticket,
                                        event
                                          .target
                                          .value
                                      )
                                    }
                                    className={`appearance-none rounded-full border py-1.5 pl-3 pr-7 text-xs font-semibold outline-none ${priorityStyle(
                                      ticket.priority
                                    )} disabled:cursor-not-allowed disabled:opacity-90`}
                                  >
                                    {PRIORITIES.map(
                                      (
                                        priority
                                      ) => (
                                        <option
                                          key={
                                            priority
                                          }
                                          value={
                                            priority
                                          }
                                        >
                                          {
                                            priority
                                          }
                                        </option>
                                      )
                                    )}
                                  </select>

                                  {isAdmin && (
                                    <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3" />
                                  )}
                                </div>
                              </td>

                              <td className="px-4 py-4 text-slate-600 dark:text-slate-300">
                                <div className="flex items-center gap-2">
                                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {getMemberName(
                                      ticket.assigned_to
                                    )
                                      .charAt(
                                        0
                                      )
                                      .toUpperCase()}
                                  </div>

                                  <span>
                                    {getMemberName(
                                      ticket.assigned_to
                                    )}
                                  </span>
                                </div>
                              </td>

                              <td className="whitespace-nowrap px-4 py-4 text-slate-500 dark:text-slate-400">
                                {formatDate(
                                  ticket.assigned_at
                                )}
                              </td>

                              <td className="whitespace-nowrap px-4 py-4 text-slate-500 dark:text-slate-400">
                                {formatDate(
                                  ticket.due_date
                                )}
                              </td>

                              <td className="whitespace-nowrap px-4 py-4 text-slate-500 dark:text-slate-400">
                                {formatDate(
                                  ticket.completed_at
                                )}
                              </td>

                              <td className="px-4 py-4">
                                <div className="relative inline-flex items-center">
                                  <select
                                    value={
                                      ticket.status
                                    }
                                    disabled={
                                      updatingTicket ===
                                      ticket.id
                                    }
                                    onChange={(
                                      event
                                    ) =>
                                      handleStatusChange(
                                        ticket,
                                        event
                                          .target
                                          .value
                                      )
                                    }
                                    className={`appearance-none rounded-full border py-1.5 pl-3 pr-7 text-xs font-semibold outline-none disabled:opacity-60 ${statusStyle(
                                      ticket.status
                                    )}`}
                                  >
                                    {STATUSES.map(
                                      (
                                        status
                                      ) => (
                                        <option
                                          key={
                                            status
                                          }
                                          value={
                                            status
                                          }
                                        >
                                          {
                                            status
                                          }
                                        </option>
                                      )
                                    )}
                                  </select>

                                  <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3" />
                                </div>
                              </td>

                              <td className="px-4 py-4">
                                {isAdmin ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditModal(
                                        ticket,
                                        selectedProject
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">
                                    —
                                  </span>
                                )}
                              </td>
                            </tr>
                          )
                        }
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* ADD / EDIT TICKET MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-auto w-full max-w-2xl overflow-visible rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div>
                <h2 className="text-xl font-semibold text-slate-800 dark:text-white">
                  {editingTicket
                    ? 'Edit Ticket'
                    : 'Add Ticket'}
                </h2>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Project:{' '}
                  {
                    selectedProject?.name
                  }
                </p>
              </div>

              <button
                type="button"
                onClick={
                  closeModal
                }
                disabled={saving}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={
                handleSaveTicket
              }
              className="space-y-5 p-6"
            >
              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Ticket Name *
                </label>

                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(
                    event
                  ) =>
                    setForm({
                      ...form,
                      title:
                        event.target
                          .value,
                    })
                  }
                  placeholder="Enter ticket name"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Task Details
                </label>

                <textarea
                  rows={4}
                  value={
                    form.description
                  }
                  onChange={(
                    event
                  ) =>
                    setForm({
                      ...form,
                      description:
                        event.target
                          .value,
                    })
                  }
                  placeholder="Describe the task..."
                  className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Task Type
                  </label>

                  <select
                    value={
                      form.task_type
                    }
                    onChange={(
                      event
                    ) =>
                      setForm({
                        ...form,
                        task_type:
                          event.target
                            .value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {TASK_TYPES.map(
                      (type) => (
                        <option
                          key={type}
                          value={type}
                        >
                          {type}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Priority
                  </label>

                  <select
                    value={
                      form.priority
                    }
                    onChange={(
                      event
                    ) =>
                      setForm({
                        ...form,
                        priority:
                          event.target
                            .value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {PRIORITIES.map(
                      (
                        priority
                      ) => (
                        <option
                          key={priority}
                          value={
                            priority
                          }
                        >
                          {
                            priority
                          }
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Due Date
                </label>

                <input
                  type="date"
                  value={
                    form.due_date
                  }
                  onChange={(
                    event
                  ) =>
                    setForm({
                      ...form,
                      due_date:
                        event.target
                          .value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="relative">
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Assign To
                </label>

                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                  <input
                    type="text"
                    value={
                      assigneeSearch
                    }
                    onFocus={() =>
                      setShowAssignees(
                        true
                      )
                    }
                    onChange={(
                      event
                    ) => {
                      setAssigneeSearch(
                        event
                          .target
                          .value
                      )

                      setShowAssignees(
                        true
                      )

                      setForm({
                        ...form,
                        assigned_to:
                          '',
                      })
                    }}
                    placeholder="Search workspace members..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                {showAssignees && (
                  <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setForm({
                          ...form,
                          assigned_to:
                            '',
                        })

                        setAssigneeSearch(
                          ''
                        )

                        setShowAssignees(
                          false
                        )
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      Unassigned
                    </button>

                    {filteredAssignees.map(
                      (
                        member
                      ) => (
                        <button
                          type="button"
                          key={
                            member.user_id
                          }
                          onClick={() => {
                            setForm({
                              ...form,
                              assigned_to:
                                member.user_id,
                            })

                            setAssigneeSearch(
                              member.full_name
                            )

                            setShowAssignees(
                              false
                            )
                          }}
                          className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
                            {member.full_name
                              .charAt(
                                0
                              )
                              .toUpperCase()}
                          </span>

                          <span>
                            {
                              member.full_name
                            }
                          </span>
                        </button>
                      )
                    )}

                    {filteredAssignees.length ===
                      0 && (
                      <p className="px-4 py-3 text-sm text-slate-500">
                        No matching
                        members
                        found.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assigned Date is
                recorded automatically
                when a member is
                selected. Completion
                Date is recorded when
                the status becomes
                Completed.
              </p>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  {editingTicket && (
                    <button
                      type="button"
                      onClick={
                        handleDeleteTicket
                      }
                      disabled={
                        saving
                      }
                      className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete Ticket
                    </button>
                  )}
                </div>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={
                      closeModal
                    }
                    disabled={
                      saving
                    }
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      saving
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving && (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    )}

                    {editingTicket
                      ? 'Save Changes'
                      : 'Create Ticket'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD PROJECT MODAL */}
      {projectModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div>
                <h2 className="text-xl font-semibold text-slate-800 dark:text-white">
                  Add Project
                </h2>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Create a new
                  project in{' '}
                  {workspace?.name ||
                    'your workspace'}
                </p>
              </div>

              <button
                type="button"
                onClick={
                  closeProjectModal
                }
                disabled={
                  creatingProject
                }
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={
                handleCreateProject
              }
              className="space-y-5 p-6"
            >
              {projectError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />

                  <span>
                    {
                      projectError
                    }
                  </span>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Project Name *
                </label>

                <input
                  type="text"
                  required
                  value={
                    projectForm.name
                  }
                  onChange={(
                    event
                  ) =>
                    setProjectForm(
                      {
                        ...projectForm,
                        name: event
                          .target
                          .value,
                      }
                    )
                  }
                  placeholder="Enter project name"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Project Key *
                </label>

                <input
                  type="text"
                  required
                  maxLength={10}
                  value={
                    projectForm.project_key
                  }
                  onChange={(
                    event
                  ) =>
                    setProjectForm(
                      {
                        ...projectForm,
                        project_key:
                          event.target.value
                            .toUpperCase()
                            .replace(
                              /[^A-Z0-9]/g,
                              ''
                            )
                            .slice(
                              0,
                              10
                            ),
                      }
                    )
                  }
                  placeholder="Example: WEB"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm uppercase text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
                />

                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  A short identifier
                  for the project,
                  such as WEB, CRM,
                  or TASK.
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Description
                </label>

                <textarea
                  rows={4}
                  value={
                    projectForm.description
                  }
                  onChange={(
                    event
                  ) =>
                    setProjectForm(
                      {
                        ...projectForm,
                        description:
                          event
                            .target
                            .value,
                      }
                    )
                  }
                  placeholder="Describe the project..."
                  className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={
                    closeProjectModal
                  }
                  disabled={
                    creatingProject
                  }
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    creatingProject
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creatingProject && (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  )}

                  {creatingProject
                    ? 'Creating...'
                    : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Tickets