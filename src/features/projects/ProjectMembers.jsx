// React hooks for storing, loading and filtering project member information.
import { useEffect, useMemo, useState } from 'react'

// Icons used in the project members interface.
import {
  Users,
  LoaderCircle,
  AlertCircle,
  Ticket,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'

// Supabase client for database operations.
import { supabase } from '../../lib/supabaseClient'

function ProjectMembers({
  projectId,
  searchQuery = '',
}) {
  // Store members derived from ticket assignments.
  const [members, setMembers] = useState([])

  // Track which member is currently expanded.
  // Only one member can be expanded at a time.
  const [expandedMemberId, setExpandedMemberId] =
    useState(null)

  // Track loading state.
  const [loading, setLoading] = useState(true)

  // Store loading errors.
  const [error, setError] = useState('')

  // -------------------------------------------------------
  // LOAD PROJECT MEMBERS
  // -------------------------------------------------------

  async function loadMembers() {
    setLoading(true)
    setError('')

    try {
      // Get all tickets belonging to this project
      // that have been assigned to a user.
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
            assigned_to
          `
        )
        .eq('project_id', projectId)
        .not('assigned_to', 'is', null)

      if (ticketError) {
        throw ticketError
      }

      // If there are no assigned tickets,
      // there are no members to display.
      if (!ticketData || ticketData.length === 0) {
        setMembers([])
        setExpandedMemberId(null)
        return
      }

      // Get unique user IDs from assigned_to.
      const userIds = [
        ...new Set(
          ticketData
            .map((ticket) => ticket.assigned_to)
            .filter(Boolean)
        ),
      ]

      // Fetch profile information.
      const {
        data: profileData,
        error: profileError,
      } = await supabase
        .from('profiles')
        .select('id, full_name, member_code')
        .in('id', userIds)

      if (profileError) {
        throw profileError
      }

      // Create profile lookup map.
      const profileMap = new Map(
        (profileData || []).map((profile) => [
          profile.id,
          profile,
        ])
      )

      // Group tickets by assigned user.
      const memberMap = new Map()

      ticketData.forEach((ticket) => {
        const userId = ticket.assigned_to

        if (!userId) {
          return
        }

        if (!memberMap.has(userId)) {
          memberMap.set(userId, {
            userId,
            profile: profileMap.get(userId) || null,
            tickets: [],
          })
        }

        memberMap.get(userId).tickets.push(ticket)
      })

      // Convert map into array.
      const projectMembers = Array.from(
        memberMap.values()
      )

      // Sort members by number of assigned tickets,
      // highest first.
      projectMembers.sort(
        (a, b) =>
          b.tickets.length - a.tickets.length
      )

      setMembers(projectMembers)

      // If the currently expanded member no longer exists,
      // close the expanded section.
      setExpandedMemberId((currentId) => {
        if (
          currentId &&
          !projectMembers.some(
            (member) => member.userId === currentId
          )
        ) {
          return null
        }

        return currentId
      })
    } catch (err) {
      setError(
        err.message ||
          'Unable to load project members.'
      )
    } finally {
      setLoading(false)
    }
  }

  // -------------------------------------------------------
  // LOAD WHEN PROJECT CHANGES
  // -------------------------------------------------------

  useEffect(() => {
    if (projectId) {
      loadMembers()
    }
  }, [projectId])

  // -------------------------------------------------------
  // SEARCH FILTER
  // -------------------------------------------------------

  const filteredMembers = useMemo(() => {
    const search = searchQuery
      .trim()
      .toLowerCase()

    if (!search) {
      return members
    }

    return members.filter((member) => {
      const name =
        member.profile?.full_name
          ?.toLowerCase() || ''

      const memberCode =
        member.profile?.member_code
          ?.toLowerCase() || ''

      return (
        name.includes(search) ||
        memberCode.includes(search)
      )
    })
  }, [members, searchQuery])

  // -------------------------------------------------------
  // TOGGLE MEMBER
  // -------------------------------------------------------

  function handleMemberClick(userId) {
    setExpandedMemberId((currentId) =>
      currentId === userId
        ? null
        : userId
    )
  }

  // -------------------------------------------------------
  // RENDER
  // -------------------------------------------------------

  return (
    <section className="py-1">

      {/* Error message */}

      {error && (
        <div
          role="alert"
          className="my-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0"
          />

          <p>{error}</p>
        </div>
      )}

      {/* Loading */}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-500 dark:text-slate-400">

          <LoaderCircle
            size={18}
            className="animate-spin"
          />

          Loading project members...

        </div>
      ) : members.length === 0 ? (

        /* No members */

        <div className="my-6 rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">

          <Users
            size={32}
            className="mx-auto text-slate-400"
          />

          <h3 className="mt-3 font-medium text-slate-800 dark:text-white">
            No project members yet
          </h3>

          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Members will appear here automatically
            when tickets in this project are assigned
            to them.
          </p>

        </div>

      ) : filteredMembers.length === 0 ? (

        /* No search results */

        <div className="my-6 rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center dark:border-slate-700">

          <Users
            size={28}
            className="mx-auto text-slate-400"
          />

          <h3 className="mt-3 font-medium text-slate-800 dark:text-white">
            No members found
          </h3>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Try a different name or member ID.
          </p>

        </div>

      ) : (

        /* Member list */

        <div className="divide-y divide-slate-200 dark:divide-slate-800">

          {filteredMembers.map((member) => {
            const profile = member.profile
            const assignedTickets = member.tickets

            const isExpanded =
              expandedMemberId === member.userId

            // Status counts are only needed when
            // the employee is expanded.
            const completedCount =
              assignedTickets.filter(
                (ticket) =>
                  ticket.status === 'Completed'
              ).length

            const inProgressCount =
              assignedTickets.filter(
                (ticket) =>
                  ticket.status === 'In Progress'
              ).length

            const todoCount =
              assignedTickets.filter(
                (ticket) =>
                  ticket.status === 'To Do'
              ).length

            const inReviewCount =
              assignedTickets.filter(
                (ticket) =>
                  ticket.status === 'In Review'
              ).length

            return (
              <div
                key={member.userId}
                className="py-3"
              >

                {/* =================================================
                    MEMBER SUMMARY
                ================================================== */}

                <button
                  type="button"
                  onClick={() =>
                    handleMemberClick(
                      member.userId
                    )
                  }
                  className="group flex w-full items-center justify-between gap-3 rounded-xl p-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-950"
                >

                  {/* Employee */}

                  <div className="flex min-w-0 items-center gap-3">

                    {/* Avatar */}

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700 dark:bg-blue-900 dark:text-blue-200">
                      {(profile?.full_name || '?')
                        .charAt(0)
                        .toUpperCase()}
                    </div>

                    {/* Name */}

                    <div className="min-w-0">

                      <p className="truncate font-medium text-slate-800 dark:text-white">
                        {profile?.full_name ||
                          'Unnamed member'}
                      </p>

                      <p className="mt-0.5 truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                        {profile?.member_code ||
                          'Member ID unavailable'}
                      </p>

                    </div>

                  </div>

                  {/* Ticket count + arrow */}

                  <div className="flex shrink-0 items-center gap-2">

                    <div className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 dark:bg-blue-950/50">

                      <Ticket
                        size={15}
                        className="text-blue-600 dark:text-blue-400"
                      />

                      <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                        {assignedTickets.length}
                      </span>

                    </div>

                    {isExpanded ? (
                      <ChevronUp
                        size={17}
                        className="text-slate-400"
                      />
                    ) : (
                      <ChevronDown
                        size={17}
                        className="text-slate-400 transition group-hover:text-slate-600 dark:group-hover:text-slate-300"
                      />
                    )}

                  </div>

                </button>

                {/* =================================================
                    EXPANDED MEMBER CONTENT
                ================================================== */}

                {isExpanded && (
                  <div className="ml-[52px] mt-2 space-y-3">

                    {/* Status summary */}

                    <div className="flex flex-wrap gap-2">

                      {todoCount > 0 && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          To Do: {todoCount}
                        </span>
                      )}

                      {inProgressCount > 0 && (
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                          In Progress:{' '}
                          {inProgressCount}
                        </span>
                      )}

                      {inReviewCount > 0 && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                          In Review:{' '}
                          {inReviewCount}
                        </span>
                      )}

                      {completedCount > 0 && (
                        <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
                          Completed:{' '}
                          {completedCount}
                        </span>
                      )}

                    </div>

                    {/* Tickets */}

                    <div className="space-y-2">

                      {assignedTickets.map(
                        (ticket) => (
                          <div
                            key={ticket.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 dark:border-slate-800 dark:bg-slate-950"
                          >

                            <div className="flex flex-col gap-2">

                              <div className="min-w-0">

                                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  Ticket #
                                  {ticket.ticket_number}
                                </p>

                                <p className="mt-1 break-words text-sm font-medium text-slate-800 dark:text-white">
                                  {ticket.title}
                                </p>

                              </div>

                              <div className="flex flex-wrap gap-2">

                                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {ticket.status}
                                </span>

                                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                                  {ticket.priority}
                                </span>

                              </div>

                            </div>

                          </div>
                        )
                      )}

                    </div>

                  </div>
                )}

              </div>
            )
          })}

        </div>
      )}

    </section>
  )
}

export default ProjectMembers