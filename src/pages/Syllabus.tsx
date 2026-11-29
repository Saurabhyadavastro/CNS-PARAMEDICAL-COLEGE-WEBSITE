import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  FileText, 
  Download, 
  BookOpen, 
  AlertCircle, 
  RefreshCw, 
  GraduationCap, 
  ChevronRight,
  ExternalLink,
  Calendar
} from 'lucide-react';
import { 
  fetchSyllabus, 
  subscribeSyllabusChange, 
  getSyllabusPublicUrl, 
  SyllabusItem, 
  SyllabusCourse 
} from '../lib/dataStore';
import { Section } from '../components/ui/Section';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/common/Skeleton';
import { SEO } from '../components/common/SEO';

const COURSES: SyllabusCourse[] = ['ANM', 'GNM', 'B.Sc. Nursing'];

const COURSE_INFO: Record<SyllabusCourse, { code: string; duration: string; route: string; description: string }> = {
  ANM: {
    code: 'ANM',
    duration: '2 Years Diploma',
    route: '/courses/anm',
    description: 'Auxiliary Nursing & Midwifery diploma curriculum approved by UPSMFAC & INC.',
  },
  GNM: {
    code: 'GNM',
    duration: '3 Years Diploma',
    route: '/courses/gnm',
    description: 'General Nursing & Midwifery diploma curriculum with extensive hospital internship.',
  },
  'B.Sc. Nursing': {
    code: 'B.Sc. Nursing',
    duration: '4 Years Degree',
    route: '/courses/bsc-nursing',
    description: 'Bachelor of Science in Nursing 8-semester university degree curriculum.',
  },
};

export const Syllabus: React.FC = () => {
  const [syllabusList, setSyllabusList] = useState<SyllabusItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'ALL' | SyllabusCourse>('ALL');

  const loadData = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchSyllabus();
      setSyllabusList(data);
    } catch (err: any) {
      console.error('Error fetching syllabus:', err);
      setErrorMessage(err?.message || 'Could not load syllabus files at this time.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsubscribe = subscribeSyllabusChange(() => {
      loadData();
    });
    return unsubscribe;
  }, []);

  const itemsByCourse: Record<SyllabusCourse, SyllabusItem[]> = {
    ANM: syllabusList.filter((s) => s.course === 'ANM'),
    GNM: syllabusList.filter((s) => s.course === 'GNM'),
    'B.Sc. Nursing': syllabusList.filter((s) => s.course === 'B.Sc. Nursing'),
  };

  const displayedCourses = activeTab === 'ALL' ? COURSES : [activeTab];

  return (
    <div className="flex flex-col">
      <SEO
        title="Course Syllabus & Curriculum | C.N.S. Paramedical & Nursing College"
        description="Download official syllabus and curriculum PDF documents for ANM, GNM, and B.Sc. Nursing courses at C.N.S. Paramedical & Nursing College, Kannauj."
      />

      {/* Hero Header */}
      <div className="bg-navy-dark text-white py-12 md:py-16 border-b-4 border-brand">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <Badge variant="accent" size="sm" className="mb-3">
              Curriculum & Academics
            </Badge>
            <h1 className="text-3xl md:text-5xl font-extrabold text-white tracking-tight mb-4">
              Official Course Syllabus & Academic Plans
            </h1>
            <p className="text-slate-300 text-base md:text-lg leading-relaxed">
              Access and download official year-wise curriculum outlines, examination blueprints, and approved academic coursework for ANM, GNM, and B.Sc. Nursing programs.
            </p>
          </div>
        </div>
      </div>

      <Section
        id="syllabus-content"
        badge="Academic Downloads"
        title="Curriculum Guidelines by Course"
        bgVariant="surface"
      >
        {/* Error State */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-8 p-4 rounded-lg bg-status-error/10 border border-status-error/30 text-ink flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-status-error shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-bold text-status-error text-sm">Failed to Load Syllabus</h3>
              <p className="text-xs sm:text-sm text-ink-muted mt-1">{errorMessage}</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={loadData}
                className="mt-3"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Retry Loading
              </Button>
            </div>
          </div>
        )}

        {/* Tab Navigation Filter */}
        <div className="flex flex-wrap items-center gap-2 mb-8 border-b border-border-subtle pb-4">
          <button
            type="button"
            onClick={() => setActiveTab('ALL')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all focus-ring ${
              activeTab === 'ALL'
                ? 'bg-brand text-white shadow-sm'
                : 'bg-surface-light text-ink hover:bg-brand-faint hover:text-brand'
            }`}
          >
            All Courses ({syllabusList.length})
          </button>
          {COURSES.map((course) => {
            const count = itemsByCourse[course].length;
            const isActive = activeTab === course;
            return (
              <button
                key={course}
                type="button"
                onClick={() => setActiveTab(course)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all focus-ring flex items-center gap-2 ${
                  isActive
                    ? 'bg-brand text-white shadow-sm'
                    : 'bg-surface-light text-ink hover:bg-brand-faint hover:text-brand'
                }`}
              >
                <span>{course}</span>
                <span
                  className={`text-2xs px-2 py-0.5 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-border-subtle text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Loading Skeletons */}
        {isLoading && (
          <div className="space-y-8">
            {[1, 2].map((i) => (
              <div key={i} className="space-y-3">
                <Skeleton className="h-8 w-48 rounded" />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3].map((j) => (
                    <Card key={j} variant="default" padding="md" className="space-y-3">
                      <Skeleton className="h-5 w-24 rounded" />
                      <Skeleton className="h-6 w-3/4 rounded" />
                      <Skeleton className="h-4 w-1/2 rounded" />
                      <Skeleton className="h-9 w-full rounded mt-4" />
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Course Groupings */}
        {!isLoading && !errorMessage && (
          <div className="space-y-12">
            {displayedCourses.map((course) => {
              const items = itemsByCourse[course];
              const info = COURSE_INFO[course];

              return (
                <div key={course} className="space-y-4">
                  {/* Course Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-brand/20">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <GraduationCap className="w-6 h-6 text-brand shrink-0" />
                        <h2 className="text-xl sm:text-2xl font-bold text-ink">
                          {course} Syllabus
                        </h2>
                        <Badge variant="navy" size="sm">
                          {info.duration}
                        </Badge>
                      </div>
                      <p className="text-xs sm:text-sm text-ink-muted mt-1">
                        {info.description}
                      </p>
                    </div>

                    <Link
                      to={info.route}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-brand hover:text-brand-dark transition-colors shrink-0"
                    >
                      <span>Explore {course} Details</span>
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>

                  {/* Syllabus Cards or Empty State */}
                  {items.length === 0 ? (
                    <Card variant="surface-light" padding="lg" className="text-center py-10 border-dashed">
                      <BookOpen className="w-10 h-10 text-ink-light mx-auto mb-2 opacity-50" />
                      <h3 className="text-base font-bold text-ink">
                        No Syllabus Uploaded Yet for {course}
                      </h3>
                      <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto mt-1">
                        Curriculum files for {course} are being compiled or updated by the academic committee. You can also contact the admissions desk for curriculum details.
                      </p>
                      <div className="mt-4">
                        <Link to="/contact">
                          <Button variant="secondary" size="sm">
                            Enquire About {course}
                          </Button>
                        </Link>
                      </div>
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {items.map((item) => {
                        const fileUrl = getSyllabusPublicUrl(item.file_path);

                        return (
                          <Card
                            key={item.id}
                            variant="default"
                            padding="md"
                            className="flex flex-col justify-between hover:shadow-card-hover transition-all border-border-subtle group hover:border-brand/40"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2.5">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-2xs font-bold uppercase tracking-wider bg-brand-faint text-brand border border-brand/20">
                                  <FileText className="w-3 h-3 text-brand" />
                                  PDF Document
                                </span>

                                {item.year_label && (
                                  <Badge variant="accent" size="sm" className="font-semibold">
                                    <Calendar className="w-3 h-3 mr-1" />
                                    {item.year_label}
                                  </Badge>
                                )}
                              </div>

                              <h3 className="text-base sm:text-lg font-bold text-ink group-hover:text-brand transition-colors line-clamp-2">
                                {item.title}
                              </h3>

                              <p className="text-xs text-ink-light font-mono truncate mt-2 bg-surface-light px-2 py-1 rounded border border-border-subtle">
                                {item.file_name}
                              </p>
                            </div>

                            <div className="pt-4 mt-4 border-t border-border-subtle flex items-center justify-between gap-2">
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold bg-brand text-white hover:bg-brand-dark transition-colors shadow-xs focus-ring"
                              >
                                <Download className="w-4 h-4 shrink-0" />
                                <span>Download PDF</span>
                              </a>
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Academic Note Footer */}
        <div className="mt-12 p-4 rounded-xl bg-surface-light border border-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-brand-faint text-brand flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-ink">Looking for University Examination Schemes?</h4>
              <p className="text-xs text-ink-muted">
                Official UPSMFAC and Atal Bihari Vajpayee Medical University links are available on our Important Links directory.
              </p>
            </div>
          </div>
          <Link to="/important-links" className="shrink-0">
            <Button variant="secondary" size="sm" rightIcon={<ExternalLink className="w-3.5 h-3.5" />}>
              View Portals
            </Button>
          </Link>
        </div>
      </Section>
    </div>
  );
};
export default Syllabus;
