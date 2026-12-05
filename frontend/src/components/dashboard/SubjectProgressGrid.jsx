import { Icon } from '../Icons'
import { SectionCard } from './SectionCard'

export function SubjectProgressGrid({ subjects, onNavigate }) {
  return (
    <SectionCard
      title="Subject Progress"
      subtitle="Overview of your active learning tracks"
      action={
        <button
          type="button"
          className="text-link-btn"
          onClick={() => onNavigate('analytics')}
        >
          Analytics
          <Icon name="arrowRight" size={14} />
        </button>
      }
    >
      {subjects.length === 0 ? (
        <p className="empty-state">No subjects match your search.</p>
      ) : (
        <div className="subject-grid">
          {subjects.map((subject) => (
            <article key={subject.id} className="subject-card">
              <div className="subject-card-top">
                <span className={`badge badge-${subject.accent}`}>
                  {subject.modulesDone}/{subject.totalModules} modules
                </span>
                <span className="subject-percent">{subject.progress}%</span>
              </div>

              <h3 className="subject-name">{subject.name}</h3>

              <div className="progress-track">
                <div
                  className={`progress-fill progress-fill-${subject.accent}`}
                  style={{ width: `${subject.progress}%` }}
                />
              </div>

              <p className="subject-next">Next up: {subject.nextTopic}</p>
            </article>
          ))}
        </div>
      )}
    </SectionCard>
  )
}
