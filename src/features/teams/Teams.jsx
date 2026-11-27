import { useEffect, useMemo, useState } from 'react'

import {
  Users,
  LoaderCircle,
  AlertCircle,
  Search,
  UserPlus,
  UserMinus,
  RefreshCw,
  UserRound,
  CalendarDays,
  CheckCircle2,
  X,
  Mail,
} from 'lucide-react'

import { supabase } from '../../lib/supabaseClient'

function Teams() {
  const [workspace, setWorkspace] = useState(null)
  const [members, setMembers] = useState([])

  // Owner AND admin can manage members
  const [canManageMembers, setCanManageMembers] = useState(false)

  // Add member search
  const [searchType, setSearchType] = useState('memberId')
  const [memberCode, setMemberCode] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [searchResult, setSearchResult] = useState(null)
  const [memberFilter, setMemberFilter] = useState('')

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [searching, setSearching] = useState(false)
  const [adding, setAdding] = useState(false)
  const [removingUserId, setRemovingUserId] = useState(null)

  const [showAddMemberModal, setShowAddMemberModal] =
    useState(false)

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function getInitials(name) {
    if (!name || !name.trim()) return '?'

    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('')
  }

  function formatDate(dateValue) {
    if (!dateValue) return 'Date unavailable'

    const date = new Date(dateValue)

    if (Number.isNaN(date.getTime())) return 'Date unavailable'

    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }

  async function loadWorkspaceMembers(showRefresh = false) {
    if (showRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setError('')
    setCanManageMembers(false)
    setWorkspace(null)
    setMembers([])

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser()

      if (userError) throw userError

      const user = userData.user

      if (!user) {
        throw new Error('Please log in to view workspace members.')
      }

      const { data: memberships, error: membershipError } =
        await supabase
          .from('workspace_members')
          .select('workspace_id, role, joined_at')
          .eq('user_id', user.id)
          .order('joined_at', { ascending: true })

      if (membershipError) throw membershipError

      if (!memberships || memberships.length === 0) {
        localStorage.removeItem('selectedWorkspaceId')
        throw new Error('You have not joined a workspace yet.')
      }

      let selectedWorkspaceId =
        localStorage.getItem('selectedWorkspaceId')

      let currentMembership = memberships.find(
        (item) => item.workspace_id === selectedWorkspaceId
      )

      if (!currentMembership) {
        currentMembership = memberships[0]
        selectedWorkspaceId = currentMembership.workspace_id

        localStorage.setItem(
          'selectedWorkspaceId',
          selectedWorkspaceId
        )
      }

      const { data: workspaceData, error: workspaceError } =
        await supabase
          .from('workspaces')
          .select('id, name, description, created_by')
          .eq('id', selectedWorkspaceId)
          .single()

      if (workspaceError) throw workspaceError

      setWorkspace(workspaceData)

      const canManage =
        currentMembership.role === 'owner' ||
        currentMembership.role === 'admin'

      setCanManageMembers(canManage)

      const { data: membershipData, error: membersError } =
        await supabase
          .from('workspace_members')
          .select('user_id, role, joined_at')
          .eq('workspace_id', selectedWorkspaceId)
          .order('joined_at', { ascending: true })

      if (membersError) throw membersError

      const userIds = (membershipData || []).map(
        (member) => member.user_id
      )

      if (userIds.length === 0) {
        setMembers([])
        return
      }

      const { data: profiles, error: profilesError } =
        await supabase
          .from('profiles')
          .select('id, full_name, member_code')
          .in('id', userIds)

      if (profilesError) throw profilesError

      const profileById = new Map(
        (profiles || []).map((profile) => [
          profile.id,
          profile,
        ])
      )

      const combinedMembers = (membershipData || []).map(
        (member) => ({
          ...member,
          profile: profileById.get(member.user_id) || null,
        })
      )

      setMembers(combinedMembers)
    } catch (err) {
      setError(err.message || 'Could not load workspace members.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadWorkspaceMembers()

    const handleWorkspaceChange = () => {
      setSearchResult(null)
      setMemberCode('')
      setMemberEmail('')
      setMessage('')
      setError('')
      setMemberFilter('')
      setSearchType('memberId')
      setShowAddMemberModal(false)

      loadWorkspaceMembers()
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

  const filteredMembers = useMemo(() => {
    const searchText = memberFilter.trim().toLowerCase()

    if (!searchText) return members

    return members.filter((member) => {
      const name = member.profile?.full_name || ''
      const code = member.profile?.member_code || ''
      const role = member.role || ''

      return (
        name.toLowerCase().includes(searchText) ||
        code.toLowerCase().includes(searchText) ||
        role.toLowerCase().includes(searchText)
      )
    })
  }, [members, memberFilter])

  function openAddMemberModal() {
    setSearchType('memberId')
    setMemberCode('')
    setMemberEmail('')
    setSearchResult(null)
    setError('')
    setMessage('')
    setShowAddMemberModal(true)
  }

  function closeAddMemberModal() {
    if (adding || searching) return

    setShowAddMemberModal(false)
    setMemberCode('')
    setMemberEmail('')
    setSearchResult(null)
    setError('')
    setMessage('')
    setSearchType('memberId')
  }

  function handleSearchTypeChange(type) {
    if (searching || adding) return

    setSearchType(type)
    setMemberCode('')
    setMemberEmail('')
    setSearchResult(null)
    setError('')
    setMessage('')
  }

  async function handleSearch(event) {
    event.preventDefault()

    setError('')
    setMessage('')
    setSearchResult(null)

    if (!canManageMembers) {
      setError('Only workspace owners and admins can add members.')
      return
    }

    if (!workspace) {
      setError('Workspace information is unavailable.')
      return
    }

    if (searchType === 'memberId') {
      const code = memberCode.trim().toUpperCase()

      if (!code) {
        setError('Please enter a Member ID.')
        return
      }

      setSearching(true)

      try {
        const { data: profile, error: searchError } =
          await supabase
            .from('profiles')
            .select('id, full_name, member_code')
            .eq('member_code', code)
            .maybeSingle()

        if (searchError) throw searchError

        if (!profile) {
          setMessage(
            'No registered user was found with that Member ID.'
          )
          return
        }

        const alreadyMember = members.some(
          (member) => member.user_id === profile.id
        )

        if (alreadyMember) {
          setMessage(
            'This person is already a member of your workspace.'
          )
          return
        }

        setSearchResult({
          ...profile,
          email: null,
        })
      } catch (err) {
        setError(
          err.message || 'Could not search for this Member ID.'
        )
      } finally {
        setSearching(false)
      }

      return
    }

    const email = memberEmail.trim().toLowerCase()

    if (!email) {
      setError('Please enter an email address.')
      return
    }

    setSearching(true)

    try {
      const { data, error: searchError } =
        await supabase.rpc(
          'search_workspace_user_by_email',
          {
            p_workspace_id: workspace.id,
            p_email: email,
          }
        )

      if (searchError) throw searchError

      const profile = data?.[0]

      if (!profile) {
        setMessage(
          'No registered user was found with that email address.'
        )
        return
      }

      const alreadyMember = members.some(
        (member) => member.user_id === profile.id
      )

      if (alreadyMember) {
        setMessage(
          'This person is already a member of your workspace.'
        )
        return
      }

      setSearchResult(profile)
    } catch (err) {
      setError(
        err.message ||
          'Could not search for this email address.'
      )
    } finally {
      setSearching(false)
    }
  }

  async function handleAddMember() {
    if (!canManageMembers) {
      setError('Only workspace owners and admins can add members.')
      return
    }

    if (!workspace || !searchResult) return

    setAdding(true)
    setError('')
    setMessage('')

    try {
      const { error: insertError } = await supabase
        .from('workspace_members')
        .insert({
          workspace_id: workspace.id,
          user_id: searchResult.id,
          role: 'member',
        })

      if (insertError) throw insertError

      setSearchResult(null)
      setMemberCode('')
      setMemberEmail('')

      await loadWorkspaceMembers(true)

      setShowAddMemberModal(false)
      setMessage('Member added successfully.')
    } catch (err) {
      setError(
        err.message ||
          'Could not add this member. Check your workspace permissions.'
      )
    } finally {
      setAdding(false)
    }
  }

  async function handleRemoveMember(member) {
    if (!canManageMembers) {
      setError(
        'Only workspace owners and admins can remove members.'
      )
      return
    }

    if (!workspace) return

    if (member.role !== 'member') {
      setError('Only regular members can be removed.')
      return
    }

    const memberName =
      member.profile?.full_name || 'this member'

    const confirmed = window.confirm(
      `Are you sure you want to remove ${memberName} from "${workspace.name}"?`
    )

    if (!confirmed) return

    setRemovingUserId(member.user_id)
    setError('')
    setMessage('')

    try {
      const { error: deleteError } = await supabase
        .from('workspace_members')
        .delete()
        .eq('workspace_id', workspace.id)
        .eq('user_id', member.user_id)

      if (deleteError) throw deleteError

      setMessage(`${memberName} was removed from the workspace.`)

      await loadWorkspaceMembers(true)
    } catch (err) {
      setError(
        err.message ||
          'Could not remove this member. Check your workspace permissions.'
      )
    } finally {
      setRemovingUserId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-3 p-6 text-slate-600 dark:text-slate-300">
        <LoaderCircle className="h-5 w-5 animate-spin" />
        <span>Loading team members...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Page heading and actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
            <Users className="h-6 w-6" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
              Teams
            </h1>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Manage members of {workspace?.name || 'your workspace'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Add Member button */}
          <button
            type="button"
            onClick={openAddMemberModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" />
            Add Member
          </button>

          {/* Refresh button */}
          <button
            type="button"
            onClick={() => loadWorkspaceMembers(true)}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                refreshing ? 'animate-spin' : ''
              }`}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Page-level errors */}
      {error && !workspace && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

          <div>
            <p className="font-medium">Unable to load Teams</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Success and error messages */}
      {message && (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{message}</p>
        </div>
      )}

      {error && workspace && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Summary cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Total team members
            </p>

            <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>

          <p className="mt-2 text-3xl font-bold text-slate-800 dark:text-white">
            {members.length}
          </p>

          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            People in this workspace
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Workspace administrators
            </p>

            <UserRound className="h-5 w-5 text-purple-600 dark:text-purple-400" />
          </div>

          <p className="mt-2 text-3xl font-bold text-slate-800 dark:text-white">
            {
              members.filter(
                (member) =>
                  member.role === 'owner' ||
                  member.role === 'admin'
              ).length
            }
          </p>

          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Owners and admins
          </p>
        </div>
      </section>

      {/* Workspace member directory */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-5 dark:border-slate-800">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-800 dark:text-white">
                Workspace members
              </h2>

              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Showing {filteredMembers.length} of {members.length}{' '}
                members
              </p>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

              <input
                type="text"
                value={memberFilter}
                onChange={(event) =>
                  setMemberFilter(event.target.value)
                }
                placeholder="Filter members..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-blue-900"
              />

              {memberFilter && (
                <button
                  type="button"
                  onClick={() => setMemberFilter('')}
                  aria-label="Clear member filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {members.length === 0 ? (
          <div className="p-10 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />

            <p className="mt-3 font-medium text-slate-700 dark:text-slate-200">
              No workspace members found
            </p>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Members will appear here when they join this workspace.
            </p>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="p-10 text-center">
            <Search className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />

            <p className="mt-3 font-medium text-slate-700 dark:text-slate-200">
              No matching members
            </p>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Try a different name, Member ID, or role.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredMembers.map((member) => {
              const name =
                member.profile?.full_name || 'Name not provided'

              return (
                <div
                  key={member.user_id}
                  className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
                      {getInitials(name)}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800 dark:text-white">
                        {name}
                      </p>

                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {member.profile?.member_code ||
                          'Member ID unavailable'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <span
                      className={`w-fit rounded-full px-3 py-1 text-xs font-medium capitalize ${
                        member.role === 'owner'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                          : member.role === 'admin'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {member.role}
                    </span>

                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <CalendarDays className="h-4 w-4" />
                      Joined {formatDate(member.joined_at)}
                    </span>

                    {canManageMembers &&
                      member.role === 'member' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveMember(member)
                          }
                          disabled={
                            removingUserId === member.user_id
                          }
                          className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          {removingUserId === member.user_id ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserMinus className="h-4 w-4" />
                          )}

                          {removingUserId === member.user_id
                            ? 'Removing...'
                            : 'Remove'}
                        </button>
                      )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Add Member Modal */}
      {showAddMemberModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeAddMemberModal()
            }
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {/* Modal header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-blue-100 p-2 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                  <UserPlus className="h-5 w-5" />
                </div>

                <div>
                  <h2 className="font-semibold text-slate-800 dark:text-white">
                    Add Member
                  </h2>

                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Add a user to this workspace
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeAddMemberModal}
                disabled={adding || searching}
                className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-label="Close add member dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-5">
              {!canManageMembers ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

                    <div>
                      <p className="font-medium">
                        Admin or owner permission required
                      </p>

                      <p className="mt-1">
                        Only workspace owners and admins can add members.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Search type selector */}
                  <div className="mb-5">
                    <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Search by
                    </label>

                    <div className="grid grid-cols-2 rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() =>
                          handleSearchTypeChange('memberId')
                        }
                        disabled={searching || adding}
                        className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                          searchType === 'memberId'
                            ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                            : 'text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        <UserRound className="h-4 w-4" />
                        Member ID
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleSearchTypeChange('email')
                        }
                        disabled={searching || adding}
                        className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                          searchType === 'email'
                            ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                            : 'text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        <Mail className="h-4 w-4" />
                        Email
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSearch}
                    className="space-y-4"
                  >
                    {searchType === 'memberId' ? (
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                          Member ID
                        </label>

                        <div className="relative">
                          <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                          <input
                            type="text"
                            value={memberCode}
                            onChange={(event) => {
                              setMemberCode(event.target.value)
                              setSearchResult(null)
                              setMessage('')
                              setError('')
                            }}
                            placeholder="Enter Member ID"
                            autoFocus
                            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-blue-900"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                          Email address
                        </label>

                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                          <input
                            type="email"
                            value={memberEmail}
                            onChange={(event) => {
                              setMemberEmail(event.target.value)
                              setSearchResult(null)
                              setMessage('')
                              setError('')
                            }}
                            placeholder="Enter email address"
                            autoFocus
                            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-blue-900"
                          />
                        </div>

                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          Enter the exact email address used to register the account.
                        </p>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={searching || adding}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {searching ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}

                      {searching
                        ? 'Searching...'
                        : 'Search Member'}
                    </button>
                  </form>

                  {/* Search message */}
                  {message && (
                    <div className="mt-4 flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>{message}</p>
                    </div>
                  )}

                  {/* Search error */}
                  {error && (
                    <div className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-400">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>{error}</p>
                    </div>
                  )}

                  {/* Search result */}
                  {searchResult && (
                    <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/30">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
                            {getInitials(
                              searchResult.full_name
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-800 dark:text-white">
                              {searchResult.full_name ||
                                'Name not provided'}
                            </p>

                            {searchResult.email && (
                              <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-slate-500 dark:text-slate-400">
                                <Mail className="h-3.5 w-3.5 shrink-0" />
                                {searchResult.email}
                              </p>
                            )}

                            {searchResult.member_code && (
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {searchResult.member_code}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleAddMember}
                          disabled={adding}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {adding ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserPlus className="h-4 w-4" />
                          )}

                          {adding
                            ? 'Adding...'
                            : 'Add Member'}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Teams