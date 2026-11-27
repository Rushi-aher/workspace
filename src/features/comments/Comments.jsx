import { useEffect, useMemo, useState } from 'react'
import {
  MessageSquare,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Check,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
  Ticket,
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

export default function Comments() {
  const [comments, setComments] = useState([])
  const [tickets, setTickets] = useState([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [currentUser, setCurrentUser] = useState(null)

  const [search, setSearch] = useState('')
  const [ticketFilter, setTicketFilter] = useState('all')

  const [showAddModal, setShowAddModal] = useState(false)
  const [editingComment, setEditingComment] = useState(null)
  const [deletingComment, setDeletingComment] = useState(null)

  const [selectedTicket, setSelectedTicket] = useState('')
  const [commentText, setCommentText] = useState('')

  // =====================================================
  // GET CURRENT USER
  // =====================================================

  const getCurrentUser = async () => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError) {
      throw userError
    }

    if (!user) {
      throw new Error('You must be logged in to view comments.')
    }

    setCurrentUser(user)

    return user
  }

  // =====================================================
  // LOAD TICKETS
  // =====================================================

  const loadTickets = async () => {
    const { data, error: ticketsError } = await supabase
      .from('tickets')
      .select(`
        id,
        ticket_number,
        title,
        project_id
      `)
      .order('created_at', { ascending: false })

    if (ticketsError) {
      throw ticketsError
    }

    setTickets(data || [])
  }

  // =====================================================
  // LOAD COMMENTS & PROFILES (Safe JavaScript Join)
  // =====================================================

  const loadComments = async () => {
    const { data: commentsData, error: commentsError } = await supabase
      .from('comments')
      .select(`
        id,
        ticket_id,
        user_id,
        content,
        created_at,
        updated_at
      `)
      .order('created_at', { ascending: false })

    if (commentsError) {
      throw commentsError
    }

    const rawComments = commentsData || []

    // Extract unique user IDs to fetch profiles in a batch
    const userIds = [...new Set(rawComments.map((c) => c.user_id).filter(Boolean))]

    let profilesMap = {}
    if (userIds.length > 0) {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, full_name, name, email, avatar_url')
        .in('id', userIds)

      if (profilesData) {
        profilesData.forEach((p) => {
          profilesMap[p.id] = p
        })
      }
    }

    // Attach profile data locally to each comment
    const enrichedComments = rawComments.map((comment) => ({
      ...comment,
      profile: profilesMap[comment.user_id] || null,
    }))

    setComments(enrichedComments)
  }

  // =====================================================
  // INITIAL LOAD
  // =====================================================

  const loadData = async () => {
    try {
      setLoading(true)
      setError('')

      await getCurrentUser()
      await Promise.all([
        loadTickets(),
        loadComments(),
      ])
    } catch (err) {
      console.error('Comments page error:', err)
      setError(err.message || 'Unable to load comments.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // =====================================================
  // TICKET MAP
  // =====================================================

  const ticketMap = useMemo(() => {
    const map = {}

    tickets.forEach((ticket) => {
      map[ticket.id] = ticket
    })

    return map
  }, [tickets])

  // =====================================================
  // USER DETAILS RESOLVER
  // =====================================================

  const getUserDetails = (comment) => {
    if (comment.user_id === currentUser?.id) {
      return {
        name:
          currentUser?.user_metadata?.full_name ||
          currentUser?.user_metadata?.name ||
          currentUser?.email ||
          'You',
        isYou: true,
      }
    }

    const profile = comment.profile
    if (profile) {
      return {
        name: profile.full_name || profile.name || profile.email || 'Workspace Member',
        isYou: false,
      }
    }

    return { name: 'Workspace Member', isYou: false }
  }

  // =====================================================
  // FILTER COMMENTS
  // =====================================================

  const filteredComments = useMemo(() => {
    const searchValue = search.trim().toLowerCase()

    return comments.filter((comment) => {
      const ticket = ticketMap[comment.ticket_id]

      const matchesTicket =
        ticketFilter === 'all' ||
        comment.ticket_id === ticketFilter

      if (!matchesTicket) {
        return false
      }

      if (!searchValue) {
        return true
      }

      const content = comment.content?.toLowerCase() || ''
      const ticketTitle = ticket?.title?.toLowerCase() || ''
      const ticketNumber =
        String(ticket?.ticket_number || '').toLowerCase()

      const userName = getUserDetails(comment).name.toLowerCase()

      return (
        content.includes(searchValue) ||
        ticketTitle.includes(searchValue) ||
        ticketNumber.includes(searchValue) ||
        userName.includes(searchValue)
      )
    })
  }, [
    comments,
    ticketMap,
    search,
    ticketFilter,
    currentUser,
  ])

  // =====================================================
  // FORMAT DATE
  // =====================================================

  const formatDate = (dateString) => {
    if (!dateString) return ''

    return new Date(dateString).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  }

  // =====================================================
  // OPEN ADD MODAL
  // =====================================================

  const openAddModal = () => {
    setSelectedTicket('')
    setCommentText('')
    setError('')
    setShowAddModal(true)
  }

  // =====================================================
  // CLOSE MODAL
  // =====================================================

  const closeModal = () => {
    if (saving) return

    setShowAddModal(false)
    setEditingComment(null)
    setSelectedTicket('')
    setCommentText('')
  }

  // =====================================================
  // ADD COMMENT
  // =====================================================

  const handleAddComment = async (event) => {
    event.preventDefault()

    if (!selectedTicket) {
      setError('Please select a ticket.')
      return
    }

    if (!commentText.trim()) {
      setError('Please enter a comment.')
      return
    }

    try {
      setSaving(true)
      setError('')

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        throw new Error('You must be logged in.')
      }

      const { error: insertError } = await supabase
        .from('comments')
        .insert({
          ticket_id: selectedTicket,
          user_id: user.id,
          content: commentText.trim(),
        })

      if (insertError) {
        throw insertError
      }

      closeModal()
      await loadComments()
    } catch (err) {
      console.error('Add comment error:', err)
      setError(err.message || 'Unable to add comment.')
    } finally {
      setSaving(false)
    }
  }

  // =====================================================
  // OPEN EDIT
  // =====================================================

  const openEditModal = (comment) => {
    setEditingComment(comment)
    setCommentText(comment.content)
    setSelectedTicket(comment.ticket_id)
    setError('')
  }

  // =====================================================
  // UPDATE COMMENT
  // =====================================================

  const handleUpdateComment = async (event) => {
    event.preventDefault()

    if (!commentText.trim()) {
      setError('Please enter a comment.')
      return
    }

    try {
      setSaving(true)
      setError('')

      const { error: updateError } = await supabase
        .from('comments')
        .update({
          content: commentText.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingComment.id)
        .eq('user_id', currentUser.id)

      if (updateError) {
        throw updateError
      }

      closeModal()
      await loadComments()
    } catch (err) {
      console.error('Update comment error:', err)
      setError(err.message || 'Unable to update comment.')
    } finally {
      setSaving(false)
    }
  }

  // =====================================================
  // DELETE COMMENT
  // =====================================================

  const handleDeleteComment = async () => {
    if (!deletingComment) return

    try {
      setSaving(true)
      setError('')

      const { error: deleteError } = await supabase
        .from('comments')
        .delete()
        .eq('id', deletingComment.id)
        .eq('user_id', currentUser.id)

      if (deleteError) {
        throw deleteError
      }

      setDeletingComment(null)
      await loadComments()
    } catch (err) {
      console.error('Delete comment error:', err)
      setError(err.message || 'Unable to delete comment.')
    } finally {
      setSaving(false)
    }
  }

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="flex min-h-[500px] items-center justify-center">
        <div className="flex items-center gap-3 text-gray-500 dark:text-gray-400">
          <LoaderCircle className="h-5 w-5 animate-spin" />
          <span>Loading comments...</span>
        </div>
      </div>
    )
  }

  // =====================================================
  // PAGE
  // =====================================================

  return (
    <div className="space-y-6 p-6">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-900/30">
              <MessageSquare className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>

            <div>
              <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
                Comments
              </h1>

              <p className="text-sm text-gray-500 dark:text-gray-400">
                Manage discussions across your workspace tickets
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Comment
        </button>
      </div>

      {/* ERROR */}
      {error && !showAddModal && !editingComment && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

          <div className="flex-1">
            <p>{error}</p>
          </div>

          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 font-medium hover:underline"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        </div>
      )}

      {/* SEARCH + FILTER */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search comments..."
            className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          />
        </div>

        <select
          value={ticketFilter}
          onChange={(event) => setTicketFilter(event.target.value)}
          className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
        >
          <option value="all">All Tickets</option>

          {tickets.map((ticket) => (
            <option key={ticket.id} value={ticket.id}>
              #{ticket.ticket_number} - {ticket.title}
            </option>
          ))}
        </select>
      </div>

      {/* RESULT COUNT */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {filteredComments.length}{' '}
          {filteredComments.length === 1 ? 'comment' : 'comments'}
        </p>
      </div>

      {/* COMMENTS FEED (Unified WhatsApp/Slack style stream with original theme) */}
      {filteredComments.length === 0 ? (
        <div className="flex min-h-[350px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white px-6 text-center dark:border-gray-700 dark:bg-gray-900">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
            <MessageSquare className="h-6 w-6 text-gray-400" />
          </div>

          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            {search || ticketFilter !== 'all'
              ? 'No comments found'
              : 'No comments yet'}
          </h3>

          <p className="mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">
            {search || ticketFilter !== 'all'
              ? 'Try changing your search or filter.'
              : 'Comments from your workspace tickets will appear here.'}
          </p>

          {!search && ticketFilter === 'all' && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Comment
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-800">
          {filteredComments.map((comment) => {
            const ticket = ticketMap[comment.ticket_id]
            const { name: authorName, isOwnComment } = getUserDetails(comment)

            const wasEdited =
              comment.updated_at &&
              new Date(comment.updated_at).getTime() >
                new Date(comment.created_at).getTime() + 1000

            return (
              <div
                key={comment.id}
                className="group relative p-5 transition hover:bg-gray-50/50 dark:hover:bg-gray-800/40"
              >
                {/* COMMENT HEADER */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {/* ORIGINAL AVATAR STYLE */}
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                      {authorName.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                          {authorName}
                        </p>
                        {isOwnComment && (
                          <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                            You
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {formatDate(comment.created_at)}
                        {wasEdited && (
                          <span className="ml-2">
                            · Edited
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* ACTIONS */}
                  {isOwnComment && (
                    <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xs px-1 py-0.5 rounded-lg border border-gray-200 dark:border-gray-800">
                      <button
                        type="button"
                        onClick={() => openEditModal(comment)}
                        className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                        title="Edit comment"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeletingComment(comment)}
                        className="rounded-lg p-2 text-gray-500 transition hover:bg-red-50 hover:text-red-600 dark:text-gray-400 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                        title="Delete comment"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* COMMENT */}
                <p className="mt-3 pl-12 whitespace-pre-wrap text-sm leading-6 text-gray-700 dark:text-gray-300">
                  {comment.content}
                </p>

                {/* TICKET */}
                {ticket && (
                  <div className="mt-3 ml-12 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-gray-800/70 w-fit">
                    <Ticket className="h-4 w-4 shrink-0 text-blue-500" />

                    <div className="min-w-0">
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                        #{ticket.ticket_number}
                      </p>

                      <p className="truncate text-sm text-gray-700 dark:text-gray-300">
                        {ticket.title}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      {(showAddModal || editingComment) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
            {/* MODAL HEADER */}
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-800">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {editingComment
                    ? 'Edit Comment'
                    : 'Add Comment'}
                </h2>

                <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                  {editingComment
                    ? 'Update your comment'
                    : 'Add a comment to a ticket'}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed dark:hover:bg-gray-800 dark:hover:text-gray-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* MODAL FORM */}
            <form
              onSubmit={
                editingComment
                  ? handleUpdateComment
                  : handleAddComment
              }
              className="space-y-5 p-6"
            >
              {/* ERROR */}
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* TICKET */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Ticket
                </label>

                <select
                  value={selectedTicket}
                  onChange={(event) =>
                    setSelectedTicket(event.target.value)
                  }
                  disabled={!!editingComment || saving}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:disabled:bg-gray-800/50"
                >
                  <option value="">
                    Select a ticket
                  </option>

                  {tickets.map((ticket) => (
                    <option
                      key={ticket.id}
                      value={ticket.id}
                    >
                      #{ticket.ticket_number} - {ticket.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* COMMENT */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Comment
                </label>

                <textarea
                  value={commentText}
                  onChange={(event) =>
                    setCommentText(event.target.value)
                  }
                  disabled={saving}
                  rows={5}
                  placeholder="Write your comment..."
                  className="w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-500"
                />
              </div>

              {/* BUTTONS */}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      {editingComment
                        ? 'Save Changes'
                        : 'Add Comment'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION */}
      {deletingComment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <Trash2 className="h-5 w-5 text-red-600 dark:text-red-400" />
            </div>

            <h2 className="mt-4 text-lg font-semibold text-gray-900 dark:text-white">
              Delete Comment?
            </h2>

            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Are you sure you want to delete this
              comment? This action cannot be undone.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingComment(null)}
                disabled={saving}
                className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDeleteComment}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}