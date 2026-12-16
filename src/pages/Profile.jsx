import React, { useState, useEffect } from 'react'
import { Phone, Mail, Lock, Camera, ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react'
import './Profile.css'

function Profile({ profileData, setProfileData, onBack, onChangePassword }) {
  const [isEditing, setIsEditing] = useState(false)
  const [tempData, setTempData] = useState({ ...profileData })
  const [showPasswordValue, setShowPasswordValue] = useState(false)
  const [saveError, setSaveError] = useState('')

  // Keep tempData synchronized with profileData when not actively editing
  useEffect(() => {
    if (!isEditing) {
      setTempData({ ...profileData })
    }
  }, [profileData, isEditing])

  const handleEditClick = () => {
    setTempData({ ...profileData })
    setSaveError('')
    setIsEditing(true)
  }

  const handleCancelClick = () => {
    setTempData({ ...profileData })
    setSaveError('')
    setIsEditing(false)
  }

  const handleSaveClick = (e) => {
    e.preventDefault()

    if (!tempData.name?.trim()) {
      setSaveError('Name is required')
      return
    }
    if (!tempData.email?.trim()) {
      setSaveError('Email is required')
      return
    }

    setSaveError('')

    const updated = {
      ...tempData,
      name: tempData.name.trim(),
      fullName: tempData.name.trim(),
      email: tempData.email.trim(),
      phone: (tempData.phone || '').trim(),
      mobile: (tempData.phone || '').trim(),
      avatar: tempData.avatar,
      role: tempData.role || profileData.role || 'Super Admin'
    }

    setProfileData(updated)
    setTempData(updated)
    localStorage.setItem('profileData', JSON.stringify(updated))
    localStorage.setItem('adminUser', JSON.stringify(updated))
    window.dispatchEvent(new Event('profile:updated'))
    setIsEditing(false)

    window.dispatchEvent(
      new CustomEvent('app:toast', {
        detail: { text: 'Profile updated successfully.', type: 'success' }
      })
    )
  }

  const handleInputChange = (field, value) => {
    setTempData((prev) => ({
      ...prev,
      [field]: value
    }))
    if (saveError) setSaveError('')
  }

  return (
    <div className="profile-panel-container">
      <div className="profile-header-meta">
        <div className="profile-header-title-row">
          {onBack && (
            <button
              type="button"
              className="back-circle-btn"
              onClick={onBack}
              title="Back"
              aria-label="Back to previous page"
            >
              <ArrowLeft style={{ width: '18px', height: '18px' }} />
            </button>
          )}
          <div className="profile-header-text">
            <h1>Profile</h1>
            <p>Manage Your Profile</p>
          </div>
        </div>
      </div>

      <div className="profile-card-details">
        {/* Profile Card Main Row */}
        <div className="profile-identity-row">
          <div className="profile-identity-left">
            <img 
              src={profileData.avatar} 
              alt={profileData.name} 
              className="profile-large-avatar"
              onError={(e) => {
                e.target.src = 'https://via.placeholder.com/150'
              }}
            />
            <div className="profile-identity-details">
              <h2>{profileData.name}</h2>
              <span className="profile-badge">
                {profileData.role}
              </span>
            </div>
          </div>

          {!isEditing && (
            <button 
              type="button"
              className="edit-profile-btn" 
              onClick={handleEditClick}
            >
              Edit Profile
            </button>
          )}
        </div>

        {/* Profile Details Grid */}
        <div className="profile-info-grid">
          <div className="info-box-field phone">
            <div className="info-box-icon-container">
              <Phone />
            </div>
            <div className="info-box-content">
              <div className="info-box-label">Mobile Number</div>
              <div className="info-box-value">{profileData.phone || 'N/A'}</div>
            </div>
          </div>

          <div className="info-box-field email">
            <div className="info-box-icon-container">
              <Mail />
            </div>
            <div className="info-box-content">
              <div className="info-box-label">Email Address</div>
              <div className="info-box-value">{profileData.email || 'N/A'}</div>
            </div>
          </div>

          <div className="info-box-field password" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div className="info-box-icon-container">
                <Lock />
              </div>
              <div className="info-box-content">
                <div className="info-box-label">Password</div>
                <div className="info-box-value" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>
                    {showPasswordValue
                      ? (profileData.password || '*************')
                      : '••••••••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPasswordValue(!showPasswordValue)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#94a3b8',
                      padding: '2px',
                      display: 'inline-flex',
                      alignItems: 'center'
                    }}
                    title={showPasswordValue ? 'Hide password' : 'Show password'}
                    aria-label={showPasswordValue ? 'Hide password' : 'Show password'}
                  >
                    {showPasswordValue ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>
            {onChangePassword && (
              <button
                type="button"
                className="change-pass-profile-btn"
                onClick={onChangePassword}
                title="Change Password"
              >
                <KeyRound size={14} />
                Change Password
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Edit Profile Info Popup Modal */}
      {isEditing && (
        <div className="modal-overlay">
          <div className="modal-card edit-profile-modal">
            <h3 className="modal-title">Edit Profile Info</h3>
            
            {saveError && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #F87171',
                color: '#DC2626',
                padding: '10px 14px',
                borderRadius: '8px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: '500'
              }}>
                ⚠️ {saveError}
              </div>
            )}

            {/* Avatar Edit Section */}
            <div className="avatar-edit-container">
              <div className="avatar-edit-wrapper">
                <img 
                  src={tempData.avatar} 
                  alt="Profile Avatar" 
                  className="avatar-edit-image"
                />
                <button 
                  type="button" 
                  className="avatar-edit-btn" 
                  onClick={() => document.getElementById('avatar-file-input').click()}
                  title="Upload New Avatar"
                  aria-label="Upload New Avatar"
                >
                  <Camera style={{ width: '16px', height: '16px', color: '#fff' }} />
                </button>
                <input 
                  type="file" 
                  id="avatar-file-input" 
                  accept="image/*" 
                  style={{ display: 'none' }} 
                  onChange={(e) => {
                    const file = e.target.files[0]
                    if (file) {
                      const reader = new FileReader()
                      reader.onloadend = () => {
                        handleInputChange('avatar', reader.result)
                      }
                      reader.readAsDataURL(file)
                    }
                  }}
                />
              </div>
            </div>

            <form onSubmit={handleSaveClick}>
              <div className="modal-field">
                <label className="modal-label">Full Name</label>
                <input 
                  type="text" 
                  value={tempData.name || ''}
                  onChange={(e) => handleInputChange('name', e.target.value)}
                  className="modal-input"
                  required
                />
              </div>

              <div className="modal-field">
                <label className="modal-label">Email ID</label>
                <input 
                  type="email" 
                  value={tempData.email || ''}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  className="modal-input"
                  required
                />
              </div>

              <div className="modal-field">
                <label className="modal-label">Mobile Number</label>
                <input 
                  type="tel" 
                  value={tempData.phone || ''}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  className="modal-input"
                  required
                />
              </div>

              <div className="modal-actions">
                <button 
                  type="button" 
                  className="modal-btn cancel-btn" 
                  onClick={handleCancelClick}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="modal-btn submit-btn"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Profile
