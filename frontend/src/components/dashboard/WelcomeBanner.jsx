import { Icon } from '../Icons'

export function WelcomeBanner({ profile, completedGoals, totalGoals, onNavigate }) {
  const firstName = profile.name.split(' ')[0]

  return (
    <section className="welcome-banner">
      <div className="welcome-content">
        <span className="badge badge-purple">Today&apos;s Focus Workspace</span>
        <h1 className="welcome-title">Welcome back, {firstName}</h1>
        <p className="welcome-subtitle">
          You have completed <strong>{completedGoals} of {totalGoals}</strong> daily study goals.
          Keep your momentum steady before next week&apos;s mid-terms.
        </p>

        <div className="welcome-actions">
          <button
            type="button"
            className="primary-btn"
            onClick={() => onNavigate('my-learning')}
          >
            <span>Resume Learning</span>
            <Icon name="arrowRight" size={16} />
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => onNavigate('study-planner')}
          >
            <Icon name="calendar" size={16} />
            <span>View Study Planner</span>
          </button>
        </div>
      </div>

      <div className="welcome-stats">
        <div className="stat-tile">
          <span className="stat-label">Study Streak</span>
          <strong className="stat-value">{profile.streakDays} Days</strong>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Weekly Focus</span>
          <strong className="stat-value">{profile.weeklyHours}</strong>
        </div>
      </div>
    </section>
  )
}
