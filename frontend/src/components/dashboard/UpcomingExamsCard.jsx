import { Icon } from '../Icons'
import { SectionCard } from './SectionCard'

export function UpcomingExamsCard({ exams, onNavigate }) {
  return (
    <SectionCard
      title="Upcoming Examinations"
      subtitle="Stay ahead with exam dates and readiness"
      action={
        <button
          type="button"
          className="text-link-btn"
          onClick={() => onNavigate('exam-practice')}
        >
          Practice
          <Icon name="arrowRight" size={14} />
        </button>
      }
    >
      {exams.length === 0 ? (
        <p className="empty-state">No examinations match your search.</p>
      ) : (
        <ul className="exam-list">
          {exams.map((exam) => (
            <li key={exam.id} className="exam-item">
              <div className={`exam-date-box exam-date-${exam.tone}`}>
                <span className="exam-date-text">{exam.date}</span>
              </div>
              <div className="exam-details">
                <p className="exam-title">{exam.title}</p>
                <p className="exam-subject">{exam.subject}</p>
              </div>
              <div className="exam-badges">
                <span className="badge badge-neutral">{exam.daysLeft}</span>
                <span className={`badge badge-${exam.tone}`}>{exam.readiness}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
