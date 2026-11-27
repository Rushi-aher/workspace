import { useEffect, useState } from 'react'
import {
  Copy,
  Check,
  UserRound,
  Save,
  LoaderCircle,
  LockKeyhole,
  Eye,
  EyeOff,
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'

function Profile() {
  const [profile, setProfile] = useState({
    id: '',
    full_name: '',
    member_code: '',
    email: '',
  })

  const [originalProfile, setOriginalProfile] = useState(profile)
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Change password states
  const [showPasswordForm, setShowPasswordForm] = useState(false)

  const [passwords, setPasswords] = useState({
    current: '',
    newPassword: '',
    confirm: '',
  })

  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')

  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  useEffect(() => {
    loadProfile()
  }, [])

  const loadProfile = async () => {
    setLoading(true)
    setError('')

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) {
        throw userError
      }

      if (!user) {
        throw new Error('Unable to find the logged-in user.')
      }

      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, member_code')
        .eq('id', user.id)
        .single()

      if (profileError) {
        throw profileError
      }

      const profileData = {
        id: user.id,
        full_name: data?.full_name || '',
        member_code: data?.member_code || '',
        email: user.email || '',
      }

      setProfile(profileData)
      setOriginalProfile(profileData)
    } catch (err) {
      setError(err.message || 'Unable to load profile.')
    } finally {
      setLoading(false)
    }
  }

  const handleCopyMemberId = async () => {
    if (!profile.member_code) return

    await navigator.clipboard.writeText(profile.member_code)

    setCopied(true)

    setTimeout(() => {
      setCopied(false)
    }, 2000)
  }

  const handleSave = async () => {
    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          full_name: profile.full_name.trim(),
        })
        .eq('id', profile.id)

      if (updateError) {
        throw updateError
      }

      const updatedProfile = {
        ...profile,
        full_name: profile.full_name.trim(),
      }

      setProfile(updatedProfile)
      setOriginalProfile(updatedProfile)
      setEditing(false)
      setSuccess('Profile updated successfully.')
    } catch (err) {
      setError(err.message || 'Unable to update profile.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    setProfile(originalProfile)
    setEditing(false)
    setError('')
  }

  const handlePasswordChange = (field, value) => {
    setPasswords((prev) => ({
      ...prev,
      [field]: value,
    }))

    setPasswordError('')
    setPasswordSuccess('')
  }

  const handleChangePassword = async () => {
    setPasswordError('')
    setPasswordSuccess('')

    const { current, newPassword, confirm } = passwords

    if (!current) {
      setPasswordError('Please enter your current password.')
      return
    }

    if (!newPassword) {
      setPasswordError('Please enter a new password.')
      return
    }

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.')
      return
    }

    if (newPassword !== confirm) {
      setPasswordError('New password and confirm password do not match.')
      return
    }

    if (current === newPassword) {
      setPasswordError(
        'New password must be different from your current password.'
      )
      return
    }

    setChangingPassword(true)

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) {
        throw userError
      }

      if (!user?.email) {
        throw new Error('Unable to find your account email.')
      }

      // Verify current password
      const { error: signInError } =
        await supabase.auth.signInWithPassword({
          email: user.email,
          password: current,
        })

      if (signInError) {
        throw new Error('Current password is incorrect.')
      }

      // Update password
      const { error: updatePasswordError } =
        await supabase.auth.updateUser({
          password: newPassword,
        })

      if (updatePasswordError) {
        throw updatePasswordError
      }

      setPasswords({
        current: '',
        newPassword: '',
        confirm: '',
      })

      setPasswordSuccess('Password changed successfully.')
    } catch (err) {
      setPasswordError(
        err.message || 'Unable to change your password.'
      )
    } finally {
      setChangingPassword(false)
    }
  }

  const handleCancelPasswordChange = () => {
    setPasswords({
      current: '',
      newPassword: '',
      confirm: '',
    })

    setPasswordError('')
    setPasswordSuccess('')

    setShowCurrentPassword(false)
    setShowNewPassword(false)
    setShowConfirmPassword(false)

    setShowPasswordForm(false)
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <LoaderCircle className="h-7 w-7 animate-spin text-slate-500" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
          My Profile
        </h1>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your personal information and account settings.
        </p>
      </div>

      {/* Profile Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
            <UserRound className="h-8 w-8 text-slate-500 dark:text-slate-400" />
          </div>

          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {profile.full_name || 'User'}
            </h2>

            <p className="text-sm text-slate-500 dark:text-slate-400">
              {profile.email}
            </p>
          </div>
        </div>
      </div>

      {/* Error / Success */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-600 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-400">
          {success}
        </div>
      )}

      {/* Personal Information */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="font-semibold text-slate-900 dark:text-white">
            Personal Information
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Update your basic profile information.
          </p>
        </div>

        <div className="space-y-5 p-6">
          {/* Full Name */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Full Name
            </label>

            <input
              type="text"
              value={profile.full_name}
              disabled={!editing}
              onChange={(e) =>
                setProfile((prev) => ({
                  ...prev,
                  full_name: e.target.value,
                }))
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-500 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-800"
            />
          </div>

          {/* Email */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Email
            </label>

            <input
              type="email"
              value={profile.email}
              disabled
              className="w-full cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-3 py-2.5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
            />
          </div>

          {/* Member ID */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Member ID
            </label>

            <div className="flex gap-2">
              <input
                type="text"
                value={profile.member_code}
                disabled
                className="flex-1 cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-3 py-2.5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              />

              <button
                type="button"
                onClick={handleCopyMemberId}
                className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Profile Buttons */}
          <div className="flex justify-end gap-3 pt-2">
            {editing ? (
              <>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  {saving ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}

                  Save Changes
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditing(true)
                  setError('')
                  setSuccess('')
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                Edit Profile
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4 px-6 py-5">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <LockKeyhole className="h-5 w-5" />
              Change Password
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Update your account password.
            </p>
          </div>

          {!showPasswordForm && (
            <button
              type="button"
              onClick={() => {
                setShowPasswordForm(true)
                setPasswordError('')
                setPasswordSuccess('')
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Change Password
            </button>
          )}
        </div>

        {/* Password Form - Hidden Initially */}
        {showPasswordForm && (
          <div className="border-t border-slate-200 p-6 dark:border-slate-800">
            <div className="max-w-xl space-y-5">
              {/* Password Error */}
              {passwordError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                  {passwordError}
                </div>
              )}

              {/* Password Success */}
              {passwordSuccess && (
                <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-600 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-400">
                  {passwordSuccess}
                </div>
              )}

              {/* Current Password */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Current Password
                </label>

                <div className="relative">
                  <input
                    type={showCurrentPassword ? 'text' : 'password'}
                    value={passwords.current}
                    onChange={(e) =>
                      handlePasswordChange('current', e.target.value)
                    }
                    placeholder="Enter current password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-11 text-sm text-slate-900 outline-none transition focus:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowCurrentPassword((prev) => !prev)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  New Password
                </label>

                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={passwords.newPassword}
                    onChange={(e) =>
                      handlePasswordChange(
                        'newPassword',
                        e.target.value
                      )
                    }
                    placeholder="Enter new password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-11 text-sm text-slate-900 outline-none transition focus:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowNewPassword((prev) => !prev)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Confirm New Password
                </label>

                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={passwords.confirm}
                    onChange={(e) =>
                      handlePasswordChange('confirm', e.target.value)
                    }
                    placeholder="Confirm new password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-11 text-sm text-slate-900 outline-none transition focus:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword((prev) => !prev)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Password Buttons */}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCancelPasswordChange}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleChangePassword}
                  disabled={changingPassword}
                  className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  {changingPassword && (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  )}

                  Change Password
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Profile