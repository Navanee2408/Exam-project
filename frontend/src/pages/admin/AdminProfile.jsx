import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Save,
  Shield,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adminService } from '../../services/adminService';

export default function AdminProfile() {
  const { user, updateUser } = useAuth();
  const { addToast } = useToast();

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingProfile(true);
    adminService
      .getProfile()
      .then((profile) => {
        if (!active || !profile) return;
        setName(profile.name || '');
        setEmail(profile.email || '');
        setAvatarUrl(profile.avatarUrl || '');
        updateUser(profile);
      })
      .catch((err) => {
        if (!active) return;
        setProfileError(
          err?.response?.data?.message || err?.message || 'Unable to load administrator profile.'
        );
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [updateUser]);

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError('');
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setProfileError('Please choose a PNG, JPEG, or WEBP image file.');
      return;
    }
    if (file.size > 300 * 1024) {
      setProfileError('Profile photo must be smaller than 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setProfileError('Display name must be at least 2 characters.');
      return;
    }

    setProfileSaving(true);
    try {
      const res = await adminService.updateProfile({
        name: trimmedName,
        avatarUrl: avatarUrl.trim(),
      });
      if (res?.profile) {
        updateUser(res.profile);
        setName(res.profile.name);
        setAvatarUrl(res.profile.avatarUrl || '');
      }
      setProfileSuccess(res?.message || 'Profile updated successfully.');
      addToast({
        title: 'Profile Updated',
        message: 'Administrator profile settings saved.',
        type: 'success',
      });
    } catch (err) {
      setProfileError(
        err?.response?.data?.message ||
          err?.response?.data?.details?.[0]?.message ||
          err?.message ||
          'Failed to update profile.'
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await adminService.changePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(res?.message || 'Password updated successfully.');
      addToast({
        title: 'Password Changed',
        message: 'Administrator password updated securely.',
        type: 'success',
      });
    } catch (err) {
      setPasswordError(
        err?.response?.data?.message ||
          err?.response?.data?.details?.[0]?.message ||
          err?.message ||
          'Unable to change password.'
      );
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Profile Details Card */}
      <form
        onSubmit={handleSaveProfile}
        className="lg:col-span-7 bg-white border border-tce-border rounded-md shadow-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-tce-border pb-3">
          <div>
            <h2 className="text-sm font-heading font-bold text-tce-charcoal">
              Administrator Profile
            </h2>
            <p className="text-[11px] text-tce-muted">
              Manage your display name and profile photo for the TCE Examination Portal.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-tce-maroon-tint text-tce-maroon text-[11px] font-heading font-bold">
            <Shield className="w-3 h-3" />
            SINGLE ADMIN
          </span>
        </div>

        {loadingProfile ? (
          <div className="py-6 text-center text-xs text-tce-muted">
            <Loader2 className="w-4 h-4 animate-spin inline mr-1.5 text-tce-blue" />
            Loading profile...
          </div>
        ) : (
          <>
            {profileError && (
              <div className="p-2.5 rounded bg-tce-maroon-tint border border-red-200 text-xs text-tce-maroon flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}
            {profileSuccess && (
              <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-tce-green flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{profileSuccess}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name || 'Admin avatar'}
                  className="w-16 h-16 rounded-full object-cover border border-tce-border shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-tce-blue text-white font-heading font-bold text-lg flex items-center justify-center shrink-0">
                  {user?.avatarInitials || name?.slice(0, 2).toUpperCase() || 'AD'}
                </div>
              )}

              <div className="space-y-1.5 flex-1 min-w-0">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-tce-border bg-tce-surface hover:bg-gray-100 text-xs font-medium text-tce-charcoal cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-tce-blue" />
                  <span>Upload Profile Photo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="ml-2 text-[11px] text-tce-maroon hover:underline"
                  >
                    Remove photo
                  </button>
                )}
                <p className="text-[11px] text-tce-muted">
                  Or paste an HTTPS image URL below (PNG/JPEG/WEBP up to 300 KB).
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Profile Photo URL (Optional)
              </label>
              <input
                type="text"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
                className="w-full px-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Display Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Administrator Email (Read-Only)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={email}
                  disabled
                  readOnly
                  className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded bg-tce-surface text-tce-muted cursor-not-allowed"
                />
              </div>
              <p className="text-[11px] text-tce-muted mt-1">
                Admin email and role are locked to prevent unauthorized privilege changes.
              </p>
            </div>

            <button
              type="submit"
              disabled={profileSaving}
              className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-tce-maroon hover:bg-tce-maroon-dark text-white text-xs font-heading font-semibold disabled:opacity-60"
            >
              {profileSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{profileSaving ? 'Saving...' : 'Save Profile Changes'}</span>
            </button>
          </>
        )}
      </form>

      {/* Change Password Card */}
      <form
        onSubmit={handleChangePassword}
        className="lg:col-span-5 bg-white border border-tce-border rounded-md shadow-card p-5 space-y-4 self-start"
      >
        <div className="border-b border-tce-border pb-3">
          <h2 className="text-sm font-heading font-bold text-tce-charcoal flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-tce-blue" />
            Change Password
          </h2>
          <p className="text-[11px] text-tce-muted mt-0.5">
            Verify your current password before setting a new administrator password.
          </p>
        </div>

        {passwordError && (
          <div className="p-2.5 rounded bg-tce-maroon-tint border border-red-200 text-xs text-tce-maroon flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}
        {passwordSuccess && (
          <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-tce-green flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{passwordSuccess}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-tce-charcoal mb-1">
            Current Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-tce-charcoal mb-1">
            New Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Minimum 8 characters"
              className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-tce-charcoal mb-1">
            Confirm New Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-tce-muted absolute left-3 top-2.5" />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              className="w-full pl-9 pr-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={passwordSaving}
          className="w-full py-2 px-4 rounded bg-tce-blue hover:bg-tce-blue-dark text-white text-xs font-heading font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          {passwordSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <KeyRound className="w-3.5 h-3.5" />
          )}
          <span>{passwordSaving ? 'Updating Password...' : 'Update Password'}</span>
        </button>
      </form>
    </div>
  );
}
