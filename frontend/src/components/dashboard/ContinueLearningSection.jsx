import { Icon } from '../Icons'
import { SectionCard } from './SectionCard'

export function ContinueLearningSection({ courses, onNavigate }) {
  return (
    <SectionCard
      title="Continue Learning"
      subtitle="Pick up right where you left off"
      action={
        <button
          type="button"
          className="text-link-btn"
          onClick={() => onNavigate('my-learning')}
        >
          All courses
          <Icon name="arrowRight" size={14} />
        </button>
      }
    >
      {courses.length === 0 ? (
        <p className="empty-state">No active courses match your search.</p>
      ) : (
        <div className="continue-list">
          {courses.map((course) => (
            <article key={course.id} className="continue-card">
              <div className="continue-top">
                <span className="badge badge-blue">{course.tag}</span>
                <span className="continue-time">
                  <Icon name="clock" size={14} />
                  {course.timeLeft}
                </span>
              </div>

              <h3 className="continue-course">{course.course}</h3>
              <p className="continue-lesson">{course.lesson}</p>

              <div className="continue-footer">
                <div className="continue-progress-group">
                  <div className="progress-track">
                    <div
                      className="progress-fill progress-fill-purple"
                      style={{ width: `${course.progress}%` }}
                    />
                  </div>
                  <span className="progress-percent">{course.progress}%</span>
                </div>

                <button
                  type="button"
                  className="secondary-btn secondary-btn-sm"
                  onClick={() => onNavigate('my-learning')}
                >
                  Continue
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </SectionCard>
  )
}
