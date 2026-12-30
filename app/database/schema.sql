PRAGMA foreign_keys = ON;

-- Which version of the reference files is loaded.
CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT, password_hash TEXT,
  google_id TEXT, avatar TEXT, email_verified INTEGER DEFAULT 0, onboarding_done INTEGER DEFAULT 0,
  is_admin INTEGER DEFAULT 0, session_key TEXT, created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES users(id), tenth_board TEXT, tenth_percent REAL, twelfth_board TEXT,
  twelfth_stream TEXT, twelfth_percent REAL, bachelors_university TEXT, bachelors_university_tier TEXT,
  bachelors_field TEXT, bachelors_gpa REAL, bachelors_gpa_scale REAL DEFAULT 10,
  bachelors_graduation_year INTEGER, gre_total INTEGER, gre_verbal INTEGER, gre_quant INTEGER,
  gmat_total INTEGER, gmat_verbal INTEGER, gmat_quant INTEGER, ielts_overall REAL, toefl_total INTEGER,
  duolingo_score INTEGER, total_work_exp_months INTEGER, current_employer TEXT, current_role TEXT,
  research_papers INTEGER DEFAULT 0, open_source_contribs INTEGER DEFAULT 0, github_url TEXT,
  projects_count INTEGER, awards_and_honors TEXT, family_income_lpa REAL, savings_lakhs REAL,
  property_value_lakhs REAL, existing_emis_monthly REAL, cibil_score INTEGER, target_degree TEXT,
  target_fields TEXT, target_countries TEXT, target_year INTEGER, budget_total_lakhs REAL,
  max_loan_lakhs REAL, overall_profile_score REAL, academic_score REAL, test_score REAL, work_exp_score REAL,
  research_score REAL, extracurric_score REAL, financial_health_score REAL, last_analyzed_at TEXT,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS resumes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id), file_name TEXT, file_size INTEGER, storage_id TEXT,
  uploaded_at TEXT DEFAULT (datetime('now')), is_primary INTEGER DEFAULT 0, ai_analysis TEXT,
  ai_score_overall REAL, ai_score_academic REAL, ai_score_skills REAL, ai_score_presentation REAL,
  ai_feedback_summary TEXT, ai_analyzed_at TEXT, analysis_status TEXT DEFAULT 'pending', updated_at TEXT
);

CREATE TABLE IF NOT EXISTS portfolios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id), url TEXT, crawled_content TEXT, tech_stack_found TEXT,
  technical_score REAL, content_score REAL, overall_score REAL, ai_summary TEXT, improvement_tips TEXT,
  crawl_status TEXT DEFAULT 'pending', crawled_at TEXT, updated_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS countries (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT, continent TEXT, currency TEXT, currency_symbol TEXT, flag_emoji TEXT,
  exchange_rate_to_inr REAL, exchange_rate_updated_at TEXT,
  student_visa_name TEXT, visa_application_url TEXT, post_study_work_name TEXT,
  student_visa_fee_local REAL, work_hrs_week_during_study REAL,
  post_study_work_months INTEGER, living_cost_year_local REAL,
  rules TEXT, rules_checked_on TEXT, -- JSON: value, source, status and note for each figure above
  avg_rent_shared_1bhk REAL, avg_groceries_monthly REAL,
  avg_transport_monthly REAL, avg_phone_internet_monthly REAL,
  top_cities_for_jobs TEXT, healthcare_system_type TEXT,
  recommended_banks TEXT, banking_setup_docs TEXT, remittance_services TEXT,
  tax_filing_deadline TEXT, sim_card_providers TEXT, transport_passes TEXT,
  grocery_stores TEXT, indian_embassy_url TEXT, emergency_number TEXT, police_number TEXT
);

CREATE TABLE IF NOT EXISTS universities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  country_id INTEGER REFERENCES countries(id), name TEXT, short_name TEXT, slug TEXT UNIQUE, city TEXT,
  state_province TEXT, website TEXT, college_scorecard_id INTEGER, university_type TEXT,
  total_students INTEGER, undergrad_students INTEGER, grad_students INTEGER, undergrad_admission_rate REAL,
  undergrad_tuition_local REAL, living_cost_local REAL, data_source TEXT DEFAULT 'manual',
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  university_id INTEGER REFERENCES universities(id), name TEXT, short_name TEXT, slug TEXT, department TEXT,
  school TEXT, degree TEXT, cip_code TEXT, tuition_per_year REAL, coa_tuition_local REAL,
  coa_living_local REAL, coa_total_local REAL, coa_total_inr REAL, gre_required INTEGER DEFAULT 0,
  ielts_required INTEGER DEFAULT 1, toefl_required INTEGER DEFAULT 1, median_starting_salary_local REAL,
  stem_designated INTEGER DEFAULT 0, graduates_count INTEGER, median_salary_4yr_local REAL,
  data_source TEXT DEFAULT 'scraped', created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(university_id, slug)
);

CREATE TABLE IF NOT EXISTS crowdsourced_data_points (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER REFERENCES courses(id), submitted_by_user_id INTEGER, gpa_forty REAL, gre_total INTEGER,
  gre_verbal INTEGER, gre_quant INTEGER, gmat_total INTEGER, ielts_score REAL, work_exp_years REAL,
  bachelors_field TEXT, projects_count INTEGER, semester_applied TEXT, result TEXT,
  verified INTEGER DEFAULT 0, submitted_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lenders (
  id INTEGER PRIMARY KEY,
  name TEXT, short_name TEXT UNIQUE, type TEXT, website_url TEXT, apply_url TEXT,
  product_name TEXT, rate_min REAL, rate_max REAL, rate_type TEXT,
  max_loan_lakhs_secured REAL, max_loan_lakhs_unsecured REAL, min_loan_lakhs REAL,
  processing_fee_percent REAL, margin_money_percent REAL,
  accepted_collateral_types TEXT, coapplicant_required INTEGER,
  countries_supported TEXT, moratorium_post_grad INTEGER,
  special_features TEXT, watch_out_for TEXT, status TEXT, source TEXT
);

CREATE TABLE IF NOT EXISTS admit_predictions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  course_id INTEGER REFERENCES courses(id),
  university_id INTEGER REFERENCES universities(id), resume_score_used REAL, admit_probability REAL,
  admit_category TEXT, confidence_score REAL, strength_factors TEXT, weakness_factors TEXT,
  missing_requirements TEXT, improvement_actions TEXT, total_cost_inr REAL, loan_required_inr REAL,
  financial_feasibility_score REAL, similar_admitted INTEGER DEFAULT 0, similar_rejected INTEGER DEFAULT 0,
  similar_data_points INTEGER DEFAULT 0, ai_narrative TEXT, checklist TEXT,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS scholarships (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, slug TEXT UNIQUE, provider TEXT, provider_type TEXT,
  provider_country TEXT, target_countries TEXT, target_degrees TEXT, open_to TEXT, target_fields TEXT,
  currency TEXT DEFAULT 'USD', renewable INTEGER DEFAULT 0, application_url TEXT, deadline TEXT, tips TEXT,
  is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS scholarship_saves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  scholarship_id INTEGER REFERENCES scholarships(id),
  UNIQUE(user_id, scholarship_id)
);

CREATE TABLE IF NOT EXISTS budget_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  month INTEGER, year INTEGER, country_code TEXT, city_name TEXT,
  currency TEXT, exchange_rate_used REAL,
  part_time_income REAL DEFAULT 0, ta_ra_stipend REAL DEFAULT 0,
  freelance_income REAL DEFAULT 0, other_income REAL DEFAULT 0,
  rent REAL DEFAULT 0, groceries REAL DEFAULT 0, dining_out REAL DEFAULT 0,
  transport REAL DEFAULT 0, utilities REAL DEFAULT 0,
  phone_internet REAL DEFAULT 0, health_insurance REAL DEFAULT 0,
  medical_expenses REAL DEFAULT 0, entertainment REAL DEFAULT 0,
  clothing REAL DEFAULT 0, books REAL DEFAULT 0,
  travel_within_country REAL DEFAULT 0, travel_to_india REAL DEFAULT 0,
  remittance_to_india REAL DEFAULT 0, university_fees REAL DEFAULT 0,
  miscellaneous REAL DEFAULT 0, notes TEXT,
  total_income REAL DEFAULT 0, total_expense REAL DEFAULT 0, net_savings REAL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, month, year)
);

CREATE TABLE IF NOT EXISTS loan_trackers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id), lender_name TEXT, product_name TEXT, principal_inr REAL,
  interest_rate REAL, rate_type TEXT DEFAULT 'floating', tenure_months INTEGER, emi_amount_monthly REAL,
  total_paid_so_far REAL DEFAULT 0, principal_repaid REAL DEFAULT 0, interest_paid_so_far REAL DEFAULT 0,
  remaining_principal REAL, status TEXT DEFAULT 'sanctioned', last_payment_date TEXT, notes TEXT,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS emi_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  loan_tracker_id INTEGER REFERENCES loan_trackers(id), paid_date TEXT, amount REAL, principal_part REAL,
  interest_part REAL, status TEXT
);

-- Community rows may outlive or arrive before their author's row, so these
-- user_id columns carry no foreign key.
CREATE TABLE IF NOT EXISTS community_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, category TEXT, country_code TEXT,
  university_slug TEXT, course_id INTEGER, city TEXT, title TEXT, content TEXT, upvotes INTEGER DEFAULT 0,
  downvotes INTEGER DEFAULT 0, comments_count INTEGER DEFAULT 0, is_verified INTEGER DEFAULT 0,
  is_pinned INTEGER DEFAULT 0, is_anonymous INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS community_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER REFERENCES community_posts(id),
  user_id INTEGER,
  content TEXT, upvotes INTEGER DEFAULT 0, is_anonymous INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS community_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER REFERENCES community_posts(id),
  user_id INTEGER,
  type TEXT, UNIQUE(post_id, user_id)
);

CREATE TABLE IF NOT EXISTS saved_universities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  university_id INTEGER REFERENCES universities(id), notes TEXT,
  UNIQUE(user_id, university_id)
);

CREATE TABLE IF NOT EXISTS saved_courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  course_id INTEGER REFERENCES courses(id), notes TEXT,
  UNIQUE(user_id, course_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  type TEXT, title TEXT, body TEXT, action_url TEXT,
  is_read INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_shortlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES users(id),
  kanban_state TEXT, -- JSON blob of the kanban columns
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_universities_country ON universities(country_id);
CREATE INDEX IF NOT EXISTS idx_courses_university ON courses(university_id);
CREATE INDEX IF NOT EXISTS idx_resumes_user ON resumes(user_id);
CREATE INDEX IF NOT EXISTS idx_predictions_user ON admit_predictions(user_id);
CREATE INDEX IF NOT EXISTS idx_community_category ON community_posts(category);
CREATE INDEX IF NOT EXISTS idx_community_country ON community_posts(country_code);
CREATE INDEX IF NOT EXISTS idx_budget_user_year ON budget_logs(user_id, year);
CREATE INDEX IF NOT EXISTS idx_courses_cost ON courses(coa_total_local);
CREATE INDEX IF NOT EXISTS idx_courses_salary ON courses(median_starting_salary_local);
