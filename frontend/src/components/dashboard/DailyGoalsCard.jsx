import { Icon } from '../Icons'
import { SectionCard } from './SectionCard'

export function DailyGoalsCard({ goals, onToggleGoal }) {
  const completedCount = goals.filter((goal) => goal.completed).length
  const percent = goals.length > 0 ? Math.round((completedCount / goals.length) * 100) : 0

  return (
    <SectionCard
      title="Daily Study Goals"
      subtitle="Check off tasks as you finish each study block"
      action={
        <span className="badge badge-blue">
          {completedCount}/{goals.length} done
        </span>
      }
    >
      <div className="goal-progress-wrap">
        <div className="progress-track">
          <div className="progress-fill progress-fill-blue" style={{ width: `${percent}%` }} />
        </div>
        <span className="progress-percent">{percent}%</span>
      </div>

      {goals.length === 0 ? (
        <p className="empty-state">No study goals match your search.</p>
      ) : (
        <ul className="goal-list">
          {goals.map((goal) => (
            <li key={goal.id}>
              <label className={`goal-item ${goal.completed ? 'goal-completed' : ''}`}>
                <input
                  type="checkbox"
                  checked={goal.completed}
                  onChange={() => onToggleGoal(goal.id)}
                />
                <div className="goal-info">
                  <span className="goal-title">{goal.title}</span>
                  <span className="goal-meta">{goal.subject}</span>
                </div>
                <span className="goal-duration">
                  <Icon name="clock" size={14} />
                  {goal.duration}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
