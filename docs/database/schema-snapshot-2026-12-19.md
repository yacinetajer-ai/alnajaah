# Supabase production schema snapshot — 2026-12-19

> Read-only catalog export for project znmlvcgtjnafnzditbhn. Descriptive snapshot only; not a migration baseline and not safe to replay. Captures catalog definitions and ACL metadata, not application row contents.

## Counts

- tables: 30
- columns: 274
- constraints: 141
- indexes: 93
- policies: 57
- functions: 35
- triggers: 1

## Table columns

```json
[
  {
    "table": "ai_conversation_messages",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "conversation_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "user_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "role",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "content",
        "type": "jsonb",
        "default": null,
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "ai_conversations",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "user_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "title",
        "type": "text",
        "default": "'محادثة جديدة'::text",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "ai_provider_configs",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "name",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "provider_type",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "model_id",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "base_url",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "account_id",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "secret_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "priority",
        "type": "integer",
        "default": "100",
        "nullable": false
      },
      {
        "name": "monthly_quota",
        "type": "integer",
        "default": null,
        "nullable": true
      },
      {
        "name": "monthly_requests",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "quota_period",
        "type": "date",
        "default": "(date_trunc('month'::text, now()))::date",
        "nullable": false
      },
      {
        "name": "is_enabled",
        "type": "boolean",
        "default": "false",
        "nullable": false
      },
      {
        "name": "last_status",
        "type": "text",
        "default": "'not_tested'::text",
        "nullable": false
      },
      {
        "name": "last_error",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "last_tested_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_by",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "ai_user_provider_keys",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "user_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "provider_type",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "model_id",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "base_url",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "secret_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "is_enabled",
        "type": "boolean",
        "default": "true",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "account_id",
        "type": "text",
        "default": null,
        "nullable": true
      }
    ]
  },
  {
    "table": "announcements",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "title",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "body",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "is_published",
        "type": "boolean",
        "default": "false",
        "nullable": false
      },
      {
        "name": "published_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "institution_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      }
    ]
  },
  {
    "table": "audit_logs",
    "columns": [
      {
        "name": "id",
        "type": "bigint",
        "default": null,
        "nullable": false
      },
      {
        "name": "actor_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "action",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "entity_type",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "entity_id",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "details",
        "type": "jsonb",
        "default": "'{}'::jsonb",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "class_group_members",
    "columns": [
      {
        "name": "group_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "user_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "member_role",
        "type": "text",
        "default": "'student'::text",
        "nullable": false
      },
      {
        "name": "joined_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "class_groups",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "institution_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "name",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "grade",
        "type": "text",
        "default": "'4 متوسط'::text",
        "nullable": false
      },
      {
        "name": "academic_year",
        "type": "text",
        "default": "'2026-2027'::text",
        "nullable": false
      },
      {
        "name": "subject_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "teacher_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "invite_code",
        "type": "text",
        "default": "upper(substr(encode(gen_random_bytes(8), 'hex'::text), 1, 10))",
        "nullable": false
      },
      {
        "name": "is_active",
        "type": "boolean",
        "default": "true",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "class_messages",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "group_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "sender_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "body",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "attachments",
        "type": "jsonb",
        "default": "'[]'::jsonb",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "edited_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "deleted_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      }
    ]
  },
  {
    "table": "contact_channels",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "channel_type",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "label",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "value",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "is_active",
        "type": "boolean",
        "default": "true",
        "nullable": false
      },
      {
        "name": "sort_order",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "enrollments",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "student_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "institution_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "class_label",
        "type": "text",
        "default": null,
        "nullable": true
      }
    ]
  },
  {
    "table": "exam_papers",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "subject_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "year",
        "type": "integer",
        "default": null,
        "nullable": false
      },
      {
        "name": "exam_type",
        "type": "text",
        "default": "'BEM'::text",
        "nullable": false
      },
      {
        "name": "title",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "image_paths",
        "type": "ARRAY",
        "default": "'{}'::text[]",
        "nullable": false
      },
      {
        "name": "solution_paths",
        "type": "ARRAY",
        "default": "'{}'::text[]",
        "nullable": false
      },
      {
        "name": "source_label",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "is_published",
        "type": "boolean",
        "default": "false",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "institution_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "session",
        "type": "text",
        "default": "'الدورة العادية'::text",
        "nullable": false
      },
      {
        "name": "source_url",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "license_note",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "verification_status",
        "type": "text",
        "default": "'pending'::text",
        "nullable": false
      },
      {
        "name": "is_official",
        "type": "boolean",
        "default": "false",
        "nullable": false
      },
      {
        "name": "verified_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "paper_sha256s",
        "type": "ARRAY",
        "default": "'{}'::text[]",
        "nullable": false
      },
      {
        "name": "solution_sha256s",
        "type": "ARRAY",
        "default": "'{}'::text[]",
        "nullable": false
      },
      {
        "name": "paper_sizes",
        "type": "ARRAY",
        "default": "'{}'::bigint[]",
        "nullable": false
      },
      {
        "name": "solution_sizes",
        "type": "ARRAY",
        "default": "'{}'::bigint[]",
        "nullable": false
      },
      {
        "name": "paper_page_counts",
        "type": "ARRAY",
        "default": "'{}'::integer[]",
        "nullable": false
      },
      {
        "name": "solution_page_counts",
        "type": "ARRAY",
        "default": "'{}'::integer[]",
        "nullable": false
      }
    ]
  },
  {
    "table": "favorites",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "student_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "lesson_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "exam_paper_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "institutions",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "name",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "slug",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "wilaya",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "municipality",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "address",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "is_active",
        "type": "boolean",
        "default": "true",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "lesson_progress",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "student_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "lesson_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "completed_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "lessons",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "subject_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "title",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "level",
        "type": "text",
        "default": "'4 متوسط'::text",
        "nullable": false
      },
      {
        "name": "unit",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "content",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "source_label",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "is_published",
        "type": "boolean",
        "default": "false",
        "nullable": false
      },
      {
        "name": "created_by",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "institution_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "detailed_content",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "examples",
        "type": "jsonb",
        "default": "'[]'::jsonb",
        "nullable": false
      },
      {
        "name": "exercises",
        "type": "jsonb",
        "default": "'[]'::jsonb",
        "nullable": false
      },
      {
        "name": "youtube_url",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "term",
        "type": "text",
        "default": "'غير محدد'::text",
        "nullable": false
      },
      {
        "name": "lesson_order",
        "type": "integer",
        "default": "0",
        "nullable": false
      }
    ]
  },
  {
    "table": "platform_settings",
    "columns": [
      {
        "name": "id",
        "type": "boolean",
        "default": "true",
        "nullable": false
      },
      {
        "name": "platform_name",
        "type": "text",
        "default": "'النجاح'::text",
        "nullable": false
      },
      {
        "name": "maintenance_mode",
        "type": "boolean",
        "default": "false",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "platform_usage_events",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "user_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "event_type",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "lesson_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "metadata",
        "type": "jsonb",
        "default": "'{}'::jsonb",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "practice_answer_keys",
    "columns": [
      {
        "name": "question_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "correct_answer",
        "type": "jsonb",
        "default": null,
        "nullable": false
      },
      {
        "name": "explanation",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "grading_rubric",
        "type": "jsonb",
        "default": "'{}'::jsonb",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "practice_attempt_answers",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "attempt_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "question_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "response",
        "type": "jsonb",
        "default": null,
        "nullable": true
      },
      {
        "name": "is_correct",
        "type": "boolean",
        "default": null,
        "nullable": true
      },
      {
        "name": "points",
        "type": "numeric",
        "default": null,
        "nullable": true
      },
      {
        "name": "feedback",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "answered_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "reviewed_by",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "reviewed_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      }
    ]
  },
  {
    "table": "practice_attempts",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "student_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "mode",
        "type": "text",
        "default": "'practice'::text",
        "nullable": false
      },
      {
        "name": "status",
        "type": "text",
        "default": "'submitted'::text",
        "nullable": false
      },
      {
        "name": "total_questions",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "objective_questions",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "correct_count",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "pending_review_count",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "score",
        "type": "numeric",
        "default": null,
        "nullable": true
      },
      {
        "name": "started_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "submitted_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "practice_questions",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "subject_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "lesson_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "institution_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "skill_code",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "skill_label",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "difficulty",
        "type": "smallint",
        "default": "2",
        "nullable": false
      },
      {
        "name": "question_type",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "prompt",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "options",
        "type": "jsonb",
        "default": "'[]'::jsonb",
        "nullable": false
      },
      {
        "name": "source_label",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "status",
        "type": "text",
        "default": "'draft'::text",
        "nullable": false
      },
      {
        "name": "created_by",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "reviewed_by",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "reviewed_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "max_points",
        "type": "numeric",
        "default": "1",
        "nullable": false
      }
    ]
  },
  {
    "table": "profiles",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "full_name",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "role",
        "type": "text",
        "default": "'student'::text",
        "nullable": false
      },
      {
        "name": "institution_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "is_active",
        "type": "boolean",
        "default": "true",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "username",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "can_use_personal_ai_key",
        "type": "boolean",
        "default": "false",
        "nullable": false
      }
    ]
  },
  {
    "table": "review_cards",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "subject_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "lesson_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "skill_code",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "card_type",
        "type": "text",
        "default": "'question'::text",
        "nullable": false
      },
      {
        "name": "front",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "back",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "source_label",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "status",
        "type": "text",
        "default": "'draft'::text",
        "nullable": false
      },
      {
        "name": "created_by",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "reviewed_by",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "reviewed_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "role_permissions",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "role",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "permission",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "scope",
        "type": "text",
        "default": "'institution'::text",
        "nullable": false
      }
    ]
  },
  {
    "table": "student_review_schedule",
    "columns": [
      {
        "name": "student_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "card_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "due_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "interval_days",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "ease_factor",
        "type": "numeric",
        "default": "2.50",
        "nullable": false
      },
      {
        "name": "repetitions",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "lapses",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "last_grade",
        "type": "smallint",
        "default": null,
        "nullable": true
      },
      {
        "name": "last_reviewed_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      }
    ]
  },
  {
    "table": "student_skill_mastery",
    "columns": [
      {
        "name": "student_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "subject_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "skill_code",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "skill_label",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "mastery_score",
        "type": "numeric",
        "default": "0",
        "nullable": false
      },
      {
        "name": "evidence_count",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "correct_count",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "confidence",
        "type": "numeric",
        "default": "0",
        "nullable": false
      },
      {
        "name": "last_practiced_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "updated_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "student_study_plan_items",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "student_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "subject_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "skill_code",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "title",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "description",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "source_attempt_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "priority",
        "type": "smallint",
        "default": "2",
        "nullable": false
      },
      {
        "name": "status",
        "type": "text",
        "default": "'pending'::text",
        "nullable": false
      },
      {
        "name": "due_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      },
      {
        "name": "completed_at",
        "type": "timestamp with time zone",
        "default": null,
        "nullable": true
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  },
  {
    "table": "subjects",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "name",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "code",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "sort_order",
        "type": "integer",
        "default": "0",
        "nullable": false
      },
      {
        "name": "is_active",
        "type": "boolean",
        "default": "true",
        "nullable": false
      }
    ]
  },
  {
    "table": "user_notifications",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "default": "gen_random_uuid()",
        "nullable": false
      },
      {
        "name": "user_id",
        "type": "uuid",
        "default": null,
        "nullable": false
      },
      {
        "name": "kind",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "title",
        "type": "text",
        "default": null,
        "nullable": false
      },
      {
        "name": "body",
        "type": "text",
        "default": "''::text",
        "nullable": false
      },
      {
        "name": "entity_type",
        "type": "text",
        "default": null,
        "nullable": true
      },
      {
        "name": "entity_id",
        "type": "uuid",
        "default": null,
        "nullable": true
      },
      {
        "name": "is_read",
        "type": "boolean",
        "default": "false",
        "nullable": false
      },
      {
        "name": "created_at",
        "type": "timestamp with time zone",
        "default": "now()",
        "nullable": false
      }
    ]
  }
]
```

## Constraints

```json
[
  {
    "name": "ai_conversation_messages_conversation_id_fkey",
    "type": "f",
    "table": "ai_conversation_messages",
    "definition": "FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE"
  },
  {
    "name": "ai_conversation_messages_pkey",
    "type": "p",
    "table": "ai_conversation_messages",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "ai_conversation_messages_role_check",
    "type": "c",
    "table": "ai_conversation_messages",
    "definition": "CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])))"
  },
  {
    "name": "ai_conversation_messages_user_id_fkey",
    "type": "f",
    "table": "ai_conversation_messages",
    "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "ai_conversations_pkey",
    "type": "p",
    "table": "ai_conversations",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "ai_conversations_user_id_fkey",
    "type": "f",
    "table": "ai_conversations",
    "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "ai_provider_configs_created_by_fkey",
    "type": "f",
    "table": "ai_provider_configs",
    "definition": "FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "ai_provider_configs_last_status_check",
    "type": "c",
    "table": "ai_provider_configs",
    "definition": "CHECK ((last_status = ANY (ARRAY['not_tested'::text, 'healthy'::text, 'failed'::text, 'quota_exhausted'::text])))"
  },
  {
    "name": "ai_provider_configs_model_id_check",
    "type": "c",
    "table": "ai_provider_configs",
    "definition": "CHECK (((length(TRIM(BOTH FROM model_id)) >= 1) AND (length(TRIM(BOTH FROM model_id)) <= 200)))"
  },
  {
    "name": "ai_provider_configs_monthly_quota_check",
    "type": "c",
    "table": "ai_provider_configs",
    "definition": "CHECK (((monthly_quota IS NULL) OR (monthly_quota > 0)))"
  },
  {
    "name": "ai_provider_configs_monthly_requests_check",
    "type": "c",
    "table": "ai_provider_configs",
    "definition": "CHECK ((monthly_requests >= 0))"
  },
  {
    "name": "ai_provider_configs_name_check",
    "type": "c",
    "table": "ai_provider_configs",
    "definition": "CHECK (((length(TRIM(BOTH FROM name)) >= 2) AND (length(TRIM(BOTH FROM name)) <= 80)))"
  },
  {
    "name": "ai_provider_configs_pkey",
    "type": "p",
    "table": "ai_provider_configs",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "ai_provider_configs_priority_check",
    "type": "c",
    "table": "ai_provider_configs",
    "definition": "CHECK (((priority >= 1) AND (priority <= 10000)))"
  },
  {
    "name": "ai_provider_configs_provider_type_check",
    "type": "c",
    "table": "ai_provider_configs",
    "definition": "CHECK ((provider_type = ANY (ARRAY['openai_compatible'::text, 'google_gemini'::text, 'anthropic'::text, 'cloudflare_workers_ai'::text, 'nvidia'::text])))"
  },
  {
    "name": "ai_user_provider_keys_model_id_check",
    "type": "c",
    "table": "ai_user_provider_keys",
    "definition": "CHECK (((length(TRIM(BOTH FROM model_id)) >= 1) AND (length(TRIM(BOTH FROM model_id)) <= 200)))"
  },
  {
    "name": "ai_user_provider_keys_pkey",
    "type": "p",
    "table": "ai_user_provider_keys",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "ai_user_provider_keys_provider_type_check",
    "type": "c",
    "table": "ai_user_provider_keys",
    "definition": "CHECK ((provider_type = ANY (ARRAY['openai_compatible'::text, 'google_gemini'::text, 'anthropic'::text, 'cloudflare_workers_ai'::text, 'nvidia'::text])))"
  },
  {
    "name": "ai_user_provider_keys_user_id_fkey",
    "type": "f",
    "table": "ai_user_provider_keys",
    "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "ai_user_provider_keys_user_id_key",
    "type": "u",
    "table": "ai_user_provider_keys",
    "definition": "UNIQUE (user_id)"
  },
  {
    "name": "announcements_institution_id_fkey",
    "type": "f",
    "table": "announcements",
    "definition": "FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE CASCADE"
  },
  {
    "name": "announcements_pkey",
    "type": "p",
    "table": "announcements",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "audit_logs_actor_id_fkey",
    "type": "f",
    "table": "audit_logs",
    "definition": "FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "audit_logs_pkey",
    "type": "p",
    "table": "audit_logs",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "class_group_members_group_id_fkey",
    "type": "f",
    "table": "class_group_members",
    "definition": "FOREIGN KEY (group_id) REFERENCES class_groups(id) ON DELETE CASCADE"
  },
  {
    "name": "class_group_members_member_role_check",
    "type": "c",
    "table": "class_group_members",
    "definition": "CHECK ((member_role = ANY (ARRAY['teacher'::text, 'student'::text])))"
  },
  {
    "name": "class_group_members_pkey",
    "type": "p",
    "table": "class_group_members",
    "definition": "PRIMARY KEY (group_id, user_id)"
  },
  {
    "name": "class_group_members_user_id_fkey",
    "type": "f",
    "table": "class_group_members",
    "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "class_groups_institution_id_fkey",
    "type": "f",
    "table": "class_groups",
    "definition": "FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE CASCADE"
  },
  {
    "name": "class_groups_invite_code_key",
    "type": "u",
    "table": "class_groups",
    "definition": "UNIQUE (invite_code)"
  },
  {
    "name": "class_groups_name_check",
    "type": "c",
    "table": "class_groups",
    "definition": "CHECK (((length(TRIM(BOTH FROM name)) >= 2) AND (length(TRIM(BOTH FROM name)) <= 120)))"
  },
  {
    "name": "class_groups_pkey",
    "type": "p",
    "table": "class_groups",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "class_groups_subject_id_fkey",
    "type": "f",
    "table": "class_groups",
    "definition": "FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL"
  },
  {
    "name": "class_groups_teacher_id_fkey",
    "type": "f",
    "table": "class_groups",
    "definition": "FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE RESTRICT"
  },
  {
    "name": "class_messages_body_check",
    "type": "c",
    "table": "class_messages",
    "definition": "CHECK (((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 4000)))"
  },
  {
    "name": "class_messages_group_id_fkey",
    "type": "f",
    "table": "class_messages",
    "definition": "FOREIGN KEY (group_id) REFERENCES class_groups(id) ON DELETE CASCADE"
  },
  {
    "name": "class_messages_pkey",
    "type": "p",
    "table": "class_messages",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "class_messages_sender_id_fkey",
    "type": "f",
    "table": "class_messages",
    "definition": "FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "contact_channels_channel_type_check",
    "type": "c",
    "table": "contact_channels",
    "definition": "CHECK ((channel_type = ANY (ARRAY['phone'::text, 'whatsapp'::text, 'email'::text, 'facebook'::text, 'instagram'::text, 'telegram'::text, 'website'::text, 'other'::text])))"
  },
  {
    "name": "contact_channels_pkey",
    "type": "p",
    "table": "contact_channels",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "enrollments_institution_id_fkey",
    "type": "f",
    "table": "enrollments",
    "definition": "FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE SET NULL"
  },
  {
    "name": "enrollments_pkey",
    "type": "p",
    "table": "enrollments",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "enrollments_student_id_fkey",
    "type": "f",
    "table": "enrollments",
    "definition": "FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "enrollments_student_id_institution_id_key",
    "type": "u",
    "table": "enrollments",
    "definition": "UNIQUE (student_id, institution_id)"
  },
  {
    "name": "exam_papers_bem_published_requires_verified",
    "type": "c",
    "table": "exam_papers",
    "definition": "CHECK (((NOT is_published) OR (exam_type <> 'BEM'::text) OR ((verification_status = 'verified'::text) AND (is_official = true) AND (COALESCE(cardinality(image_paths), 0) > 0))))"
  },
  {
    "name": "exam_papers_bem_subject_required",
    "type": "c",
    "table": "exam_papers",
    "definition": "CHECK (((exam_type <> 'BEM'::text) OR (subject_id IS NOT NULL)))"
  },
  {
    "name": "exam_papers_institution_id_fkey",
    "type": "f",
    "table": "exam_papers",
    "definition": "FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE CASCADE"
  },
  {
    "name": "exam_papers_license_note_length_check",
    "type": "c",
    "table": "exam_papers",
    "definition": "CHECK (((license_note IS NULL) OR (length(license_note) <= 1000)))"
  },
  {
    "name": "exam_papers_pkey",
    "type": "p",
    "table": "exam_papers",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "exam_papers_session_length_check",
    "type": "c",
    "table": "exam_papers",
    "definition": "CHECK ((length(session) <= 80))"
  },
  {
    "name": "exam_papers_source_url_https_check",
    "type": "c",
    "table": "exam_papers",
    "definition": "CHECK (((source_url IS NULL) OR (source_url ~ '^https://'::text)))"
  },
  {
    "name": "exam_papers_subject_id_fkey",
    "type": "f",
    "table": "exam_papers",
    "definition": "FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL"
  },
  {
    "name": "exam_papers_verification_status_check",
    "type": "c",
    "table": "exam_papers",
    "definition": "CHECK ((verification_status = ANY (ARRAY['pending'::text, 'verified'::text, 'rejected'::text])))"
  },
  {
    "name": "favorites_check",
    "type": "c",
    "table": "favorites",
    "definition": "CHECK ((num_nonnulls(lesson_id, exam_paper_id) = 1))"
  },
  {
    "name": "favorites_exam_paper_id_fkey",
    "type": "f",
    "table": "favorites",
    "definition": "FOREIGN KEY (exam_paper_id) REFERENCES exam_papers(id) ON DELETE CASCADE"
  },
  {
    "name": "favorites_lesson_id_fkey",
    "type": "f",
    "table": "favorites",
    "definition": "FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE"
  },
  {
    "name": "favorites_pkey",
    "type": "p",
    "table": "favorites",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "favorites_student_id_fkey",
    "type": "f",
    "table": "favorites",
    "definition": "FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "institutions_pkey",
    "type": "p",
    "table": "institutions",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "institutions_slug_key",
    "type": "u",
    "table": "institutions",
    "definition": "UNIQUE (slug)"
  },
  {
    "name": "lesson_progress_lesson_id_fkey",
    "type": "f",
    "table": "lesson_progress",
    "definition": "FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE"
  },
  {
    "name": "lesson_progress_pkey",
    "type": "p",
    "table": "lesson_progress",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "lesson_progress_student_id_fkey",
    "type": "f",
    "table": "lesson_progress",
    "definition": "FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "lesson_progress_student_id_lesson_id_key",
    "type": "u",
    "table": "lesson_progress",
    "definition": "UNIQUE (student_id, lesson_id)"
  },
  {
    "name": "lessons_created_by_fkey",
    "type": "f",
    "table": "lessons",
    "definition": "FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "lessons_institution_id_fkey",
    "type": "f",
    "table": "lessons",
    "definition": "FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE CASCADE"
  },
  {
    "name": "lessons_pkey",
    "type": "p",
    "table": "lessons",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "lessons_subject_id_fkey",
    "type": "f",
    "table": "lessons",
    "definition": "FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL"
  },
  {
    "name": "lessons_term_valid",
    "type": "c",
    "table": "lessons",
    "definition": "CHECK ((term = ANY (ARRAY['الفصل الأول'::text, 'الفصل الثاني'::text, 'الفصل الثالث'::text, 'غير محدد'::text])))"
  },
  {
    "name": "lessons_youtube_url_valid",
    "type": "c",
    "table": "lessons",
    "definition": "CHECK (((youtube_url IS NULL) OR (youtube_url ~ '^https://(www\\\\.)?(youtube\\\\.com|youtu\\\\.be)/'::text)))"
  },
  {
    "name": "platform_settings_id_check",
    "type": "c",
    "table": "platform_settings",
    "definition": "CHECK (id)"
  },
  {
    "name": "platform_settings_pkey",
    "type": "p",
    "table": "platform_settings",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "platform_usage_events_event_type_check",
    "type": "c",
    "table": "platform_usage_events",
    "definition": "CHECK ((event_type = ANY (ARRAY['lesson_view'::text, 'ai_use'::text])))"
  },
  {
    "name": "platform_usage_events_lesson_id_fkey",
    "type": "f",
    "table": "platform_usage_events",
    "definition": "FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL"
  },
  {
    "name": "platform_usage_events_pkey",
    "type": "p",
    "table": "platform_usage_events",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "platform_usage_events_user_id_fkey",
    "type": "f",
    "table": "platform_usage_events",
    "definition": "FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE"
  },
  {
    "name": "practice_answer_keys_pkey",
    "type": "p",
    "table": "practice_answer_keys",
    "definition": "PRIMARY KEY (question_id)"
  },
  {
    "name": "practice_answer_keys_question_id_fkey",
    "type": "f",
    "table": "practice_answer_keys",
    "definition": "FOREIGN KEY (question_id) REFERENCES practice_questions(id) ON DELETE CASCADE"
  },
  {
    "name": "practice_attempt_answers_attempt_id_fkey",
    "type": "f",
    "table": "practice_attempt_answers",
    "definition": "FOREIGN KEY (attempt_id) REFERENCES practice_attempts(id) ON DELETE CASCADE"
  },
  {
    "name": "practice_attempt_answers_attempt_id_question_id_key",
    "type": "u",
    "table": "practice_attempt_answers",
    "definition": "UNIQUE (attempt_id, question_id)"
  },
  {
    "name": "practice_attempt_answers_pkey",
    "type": "p",
    "table": "practice_attempt_answers",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "practice_attempt_answers_question_id_fkey",
    "type": "f",
    "table": "practice_attempt_answers",
    "definition": "FOREIGN KEY (question_id) REFERENCES practice_questions(id) ON DELETE RESTRICT"
  },
  {
    "name": "practice_attempt_answers_reviewed_by_fkey",
    "type": "f",
    "table": "practice_attempt_answers",
    "definition": "FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "practice_attempts_mode_check",
    "type": "c",
    "table": "practice_attempts",
    "definition": "CHECK ((mode = ANY (ARRAY['practice'::text, 'diagnostic'::text, 'bem_simulation'::text])))"
  },
  {
    "name": "practice_attempts_pkey",
    "type": "p",
    "table": "practice_attempts",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "practice_attempts_status_check",
    "type": "c",
    "table": "practice_attempts",
    "definition": "CHECK ((status = ANY (ARRAY['in_progress'::text, 'submitted'::text, 'needs_review'::text])))"
  },
  {
    "name": "practice_attempts_student_id_fkey",
    "type": "f",
    "table": "practice_attempts",
    "definition": "FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "practice_attempts_total_questions_check",
    "type": "c",
    "table": "practice_attempts",
    "definition": "CHECK (((total_questions >= 0) AND (total_questions <= 50)))"
  },
  {
    "name": "practice_questions_created_by_fkey",
    "type": "f",
    "table": "practice_questions",
    "definition": "FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "practice_questions_difficulty_check",
    "type": "c",
    "table": "practice_questions",
    "definition": "CHECK (((difficulty >= 1) AND (difficulty <= 3)))"
  },
  {
    "name": "practice_questions_institution_id_fkey",
    "type": "f",
    "table": "practice_questions",
    "definition": "FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE CASCADE"
  },
  {
    "name": "practice_questions_lesson_id_fkey",
    "type": "f",
    "table": "practice_questions",
    "definition": "FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL"
  },
  {
    "name": "practice_questions_max_points_check",
    "type": "c",
    "table": "practice_questions",
    "definition": "CHECK (((max_points > (0)::numeric) AND (max_points <= (100)::numeric)))"
  },
  {
    "name": "practice_questions_options_check",
    "type": "c",
    "table": "practice_questions",
    "definition": "CHECK ((jsonb_typeof(options) = 'array'::text))"
  },
  {
    "name": "practice_questions_pkey",
    "type": "p",
    "table": "practice_questions",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "practice_questions_prompt_check",
    "type": "c",
    "table": "practice_questions",
    "definition": "CHECK (((length(btrim(prompt)) >= 5) AND (length(btrim(prompt)) <= 6000)))"
  },
  {
    "name": "practice_questions_question_type_check",
    "type": "c",
    "table": "practice_questions",
    "definition": "CHECK ((question_type = ANY (ARRAY['multiple_choice'::text, 'true_false'::text, 'short_answer'::text, 'essay'::text])))"
  },
  {
    "name": "practice_questions_reviewed_by_fkey",
    "type": "f",
    "table": "practice_questions",
    "definition": "FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "practice_questions_status_check",
    "type": "c",
    "table": "practice_questions",
    "definition": "CHECK ((status = ANY (ARRAY['draft'::text, 'review'::text, 'published'::text, 'rejected'::text])))"
  },
  {
    "name": "practice_questions_subject_id_fkey",
    "type": "f",
    "table": "practice_questions",
    "definition": "FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT"
  },
  {
    "name": "profiles_id_fkey",
    "type": "f",
    "table": "profiles",
    "definition": "FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "profiles_institution_id_fkey",
    "type": "f",
    "table": "profiles",
    "definition": "FOREIGN KEY (institution_id) REFERENCES institutions(id) ON DELETE SET NULL"
  },
  {
    "name": "profiles_pkey",
    "type": "p",
    "table": "profiles",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "profiles_role_check",
    "type": "c",
    "table": "profiles",
    "definition": "CHECK ((role = ANY (ARRAY['super_admin'::text, 'institution_admin'::text, 'teacher'::text, 'student'::text])))"
  },
  {
    "name": "review_cards_back_check",
    "type": "c",
    "table": "review_cards",
    "definition": "CHECK (((length(btrim(back)) >= 1) AND (length(btrim(back)) <= 5000)))"
  },
  {
    "name": "review_cards_card_type_check",
    "type": "c",
    "table": "review_cards",
    "definition": "CHECK ((card_type = ANY (ARRAY['question'::text, 'definition'::text, 'law'::text, 'date'::text, 'term'::text])))"
  },
  {
    "name": "review_cards_created_by_fkey",
    "type": "f",
    "table": "review_cards",
    "definition": "FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "review_cards_front_check",
    "type": "c",
    "table": "review_cards",
    "definition": "CHECK (((length(btrim(front)) >= 2) AND (length(btrim(front)) <= 3000)))"
  },
  {
    "name": "review_cards_lesson_id_fkey",
    "type": "f",
    "table": "review_cards",
    "definition": "FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL"
  },
  {
    "name": "review_cards_pkey",
    "type": "p",
    "table": "review_cards",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "review_cards_reviewed_by_fkey",
    "type": "f",
    "table": "review_cards",
    "definition": "FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "name": "review_cards_status_check",
    "type": "c",
    "table": "review_cards",
    "definition": "CHECK ((status = ANY (ARRAY['draft'::text, 'review'::text, 'published'::text, 'rejected'::text])))"
  },
  {
    "name": "review_cards_subject_id_fkey",
    "type": "f",
    "table": "review_cards",
    "definition": "FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT"
  },
  {
    "name": "role_permissions_pkey",
    "type": "p",
    "table": "role_permissions",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "role_permissions_role_permission_scope_key",
    "type": "u",
    "table": "role_permissions",
    "definition": "UNIQUE (role, permission, scope)"
  },
  {
    "name": "role_permissions_scope_check",
    "type": "c",
    "table": "role_permissions",
    "definition": "CHECK ((scope = ANY (ARRAY['global'::text, 'institution'::text, 'self'::text])))"
  },
  {
    "name": "student_review_schedule_card_id_fkey",
    "type": "f",
    "table": "student_review_schedule",
    "definition": "FOREIGN KEY (card_id) REFERENCES review_cards(id) ON DELETE CASCADE"
  },
  {
    "name": "student_review_schedule_ease_factor_check",
    "type": "c",
    "table": "student_review_schedule",
    "definition": "CHECK (((ease_factor >= 1.30) AND (ease_factor <= 3.00)))"
  },
  {
    "name": "student_review_schedule_interval_days_check",
    "type": "c",
    "table": "student_review_schedule",
    "definition": "CHECK ((interval_days >= 0))"
  },
  {
    "name": "student_review_schedule_lapses_check",
    "type": "c",
    "table": "student_review_schedule",
    "definition": "CHECK ((lapses >= 0))"
  },
  {
    "name": "student_review_schedule_last_grade_check",
    "type": "c",
    "table": "student_review_schedule",
    "definition": "CHECK (((last_grade >= 0) AND (last_grade <= 5)))"
  },
  {
    "name": "student_review_schedule_pkey",
    "type": "p",
    "table": "student_review_schedule",
    "definition": "PRIMARY KEY (student_id, card_id)"
  },
  {
    "name": "student_review_schedule_repetitions_check",
    "type": "c",
    "table": "student_review_schedule",
    "definition": "CHECK ((repetitions >= 0))"
  },
  {
    "name": "student_review_schedule_student_id_fkey",
    "type": "f",
    "table": "student_review_schedule",
    "definition": "FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "student_skill_mastery_confidence_check",
    "type": "c",
    "table": "student_skill_mastery",
    "definition": "CHECK (((confidence >= (0)::numeric) AND (confidence <= (1)::numeric)))"
  },
  {
    "name": "student_skill_mastery_correct_count_check",
    "type": "c",
    "table": "student_skill_mastery",
    "definition": "CHECK ((correct_count >= 0))"
  },
  {
    "name": "student_skill_mastery_evidence_count_check",
    "type": "c",
    "table": "student_skill_mastery",
    "definition": "CHECK ((evidence_count >= 0))"
  },
  {
    "name": "student_skill_mastery_mastery_score_check",
    "type": "c",
    "table": "student_skill_mastery",
    "definition": "CHECK (((mastery_score >= (0)::numeric) AND (mastery_score <= (1)::numeric)))"
  },
  {
    "name": "student_skill_mastery_pkey",
    "type": "p",
    "table": "student_skill_mastery",
    "definition": "PRIMARY KEY (student_id, subject_id, skill_code)"
  },
  {
    "name": "student_skill_mastery_student_id_fkey",
    "type": "f",
    "table": "student_skill_mastery",
    "definition": "FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "student_skill_mastery_subject_id_fkey",
    "type": "f",
    "table": "student_skill_mastery",
    "definition": "FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT"
  },
  {
    "name": "student_study_plan_items_pkey",
    "type": "p",
    "table": "student_study_plan_items",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "student_study_plan_items_priority_check",
    "type": "c",
    "table": "student_study_plan_items",
    "definition": "CHECK (((priority >= 1) AND (priority <= 3)))"
  },
  {
    "name": "student_study_plan_items_source_attempt_id_fkey",
    "type": "f",
    "table": "student_study_plan_items",
    "definition": "FOREIGN KEY (source_attempt_id) REFERENCES practice_attempts(id) ON DELETE SET NULL"
  },
  {
    "name": "student_study_plan_items_status_check",
    "type": "c",
    "table": "student_study_plan_items",
    "definition": "CHECK ((status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'completed'::text, 'dismissed'::text])))"
  },
  {
    "name": "student_study_plan_items_student_id_fkey",
    "type": "f",
    "table": "student_study_plan_items",
    "definition": "FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "name": "student_study_plan_items_subject_id_fkey",
    "type": "f",
    "table": "student_study_plan_items",
    "definition": "FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT"
  },
  {
    "name": "subjects_name_key",
    "type": "u",
    "table": "subjects",
    "definition": "UNIQUE (name)"
  },
  {
    "name": "subjects_pkey",
    "type": "p",
    "table": "subjects",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "user_notifications_pkey",
    "type": "p",
    "table": "user_notifications",
    "definition": "PRIMARY KEY (id)"
  },
  {
    "name": "user_notifications_user_id_fkey",
    "type": "f",
    "table": "user_notifications",
    "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  }
]
```

## Indexes

```json
[
  {
    "name": "ai_conversation_messages_conversation_idx",
    "table": "ai_conversation_messages",
    "definition": "CREATE INDEX ai_conversation_messages_conversation_idx ON public.ai_conversation_messages USING btree (conversation_id, created_at)"
  },
  {
    "name": "ai_conversation_messages_pkey",
    "table": "ai_conversation_messages",
    "definition": "CREATE UNIQUE INDEX ai_conversation_messages_pkey ON public.ai_conversation_messages USING btree (id)"
  },
  {
    "name": "idx_ai_conversation_messages_user_id",
    "table": "ai_conversation_messages",
    "definition": "CREATE INDEX idx_ai_conversation_messages_user_id ON public.ai_conversation_messages USING btree (user_id)"
  },
  {
    "name": "ai_conversations_pkey",
    "table": "ai_conversations",
    "definition": "CREATE UNIQUE INDEX ai_conversations_pkey ON public.ai_conversations USING btree (id)"
  },
  {
    "name": "ai_conversations_user_updated_idx",
    "table": "ai_conversations",
    "definition": "CREATE INDEX ai_conversations_user_updated_idx ON public.ai_conversations USING btree (user_id, updated_at DESC)"
  },
  {
    "name": "ai_provider_configs_pkey",
    "table": "ai_provider_configs",
    "definition": "CREATE UNIQUE INDEX ai_provider_configs_pkey ON public.ai_provider_configs USING btree (id)"
  },
  {
    "name": "ai_provider_configs_routing_idx",
    "table": "ai_provider_configs",
    "definition": "CREATE INDEX ai_provider_configs_routing_idx ON public.ai_provider_configs USING btree (is_enabled, priority, created_at)"
  },
  {
    "name": "idx_ai_provider_configs_created_by",
    "table": "ai_provider_configs",
    "definition": "CREATE INDEX idx_ai_provider_configs_created_by ON public.ai_provider_configs USING btree (created_by)"
  },
  {
    "name": "ai_user_provider_keys_pkey",
    "table": "ai_user_provider_keys",
    "definition": "CREATE UNIQUE INDEX ai_user_provider_keys_pkey ON public.ai_user_provider_keys USING btree (id)"
  },
  {
    "name": "ai_user_provider_keys_user_id_key",
    "table": "ai_user_provider_keys",
    "definition": "CREATE UNIQUE INDEX ai_user_provider_keys_user_id_key ON public.ai_user_provider_keys USING btree (user_id)"
  },
  {
    "name": "announcements_pkey",
    "table": "announcements",
    "definition": "CREATE UNIQUE INDEX announcements_pkey ON public.announcements USING btree (id)"
  },
  {
    "name": "idx_announcements_institution_id",
    "table": "announcements",
    "definition": "CREATE INDEX idx_announcements_institution_id ON public.announcements USING btree (institution_id)"
  },
  {
    "name": "audit_logs_pkey",
    "table": "audit_logs",
    "definition": "CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)"
  },
  {
    "name": "idx_audit_logs_actor_id",
    "table": "audit_logs",
    "definition": "CREATE INDEX idx_audit_logs_actor_id ON public.audit_logs USING btree (actor_id)"
  },
  {
    "name": "class_group_members_pkey",
    "table": "class_group_members",
    "definition": "CREATE UNIQUE INDEX class_group_members_pkey ON public.class_group_members USING btree (group_id, user_id)"
  },
  {
    "name": "class_group_members_user_idx",
    "table": "class_group_members",
    "definition": "CREATE INDEX class_group_members_user_idx ON public.class_group_members USING btree (user_id, group_id)"
  },
  {
    "name": "class_groups_invite_code_key",
    "table": "class_groups",
    "definition": "CREATE UNIQUE INDEX class_groups_invite_code_key ON public.class_groups USING btree (invite_code)"
  },
  {
    "name": "class_groups_invite_code_normalized_unique_idx",
    "table": "class_groups",
    "definition": "CREATE UNIQUE INDEX class_groups_invite_code_normalized_unique_idx ON public.class_groups USING btree (upper(btrim(invite_code)))"
  },
  {
    "name": "class_groups_name_normalized_unique_idx",
    "table": "class_groups",
    "definition": "CREATE UNIQUE INDEX class_groups_name_normalized_unique_idx ON public.class_groups USING btree (institution_id, academic_year, lower(regexp_replace(btrim(NORMALIZE(name, NFKC)), '[[:space:]]+'::text, ' '::text, 'g'::text)))"
  },
  {
    "name": "class_groups_pkey",
    "table": "class_groups",
    "definition": "CREATE UNIQUE INDEX class_groups_pkey ON public.class_groups USING btree (id)"
  },
  {
    "name": "idx_class_groups_subject_id",
    "table": "class_groups",
    "definition": "CREATE INDEX idx_class_groups_subject_id ON public.class_groups USING btree (subject_id)"
  },
  {
    "name": "idx_class_groups_teacher_id",
    "table": "class_groups",
    "definition": "CREATE INDEX idx_class_groups_teacher_id ON public.class_groups USING btree (teacher_id)"
  },
  {
    "name": "class_messages_group_created_idx",
    "table": "class_messages",
    "definition": "CREATE INDEX class_messages_group_created_idx ON public.class_messages USING btree (group_id, created_at DESC)"
  },
  {
    "name": "class_messages_pkey",
    "table": "class_messages",
    "definition": "CREATE UNIQUE INDEX class_messages_pkey ON public.class_messages USING btree (id)"
  },
  {
    "name": "idx_class_messages_sender_id",
    "table": "class_messages",
    "definition": "CREATE INDEX idx_class_messages_sender_id ON public.class_messages USING btree (sender_id)"
  },
  {
    "name": "contact_channels_active_sort_idx",
    "table": "contact_channels",
    "definition": "CREATE INDEX contact_channels_active_sort_idx ON public.contact_channels USING btree (is_active, sort_order, created_at)"
  },
  {
    "name": "contact_channels_pkey",
    "table": "contact_channels",
    "definition": "CREATE UNIQUE INDEX contact_channels_pkey ON public.contact_channels USING btree (id)"
  },
  {
    "name": "enrollments_pkey",
    "table": "enrollments",
    "definition": "CREATE UNIQUE INDEX enrollments_pkey ON public.enrollments USING btree (id)"
  },
  {
    "name": "enrollments_student_id_institution_id_key",
    "table": "enrollments",
    "definition": "CREATE UNIQUE INDEX enrollments_student_id_institution_id_key ON public.enrollments USING btree (student_id, institution_id)"
  },
  {
    "name": "idx_enrollments_institution_id",
    "table": "enrollments",
    "definition": "CREATE INDEX idx_enrollments_institution_id ON public.enrollments USING btree (institution_id)"
  },
  {
    "name": "exam_papers_bem_year_subject_session_unique",
    "table": "exam_papers",
    "definition": "CREATE UNIQUE INDEX exam_papers_bem_year_subject_session_unique ON public.exam_papers USING btree (year, subject_id, session) WHERE ((exam_type = 'BEM'::text) AND (subject_id IS NOT NULL))"
  },
  {
    "name": "exam_papers_pkey",
    "table": "exam_papers",
    "definition": "CREATE UNIQUE INDEX exam_papers_pkey ON public.exam_papers USING btree (id)"
  },
  {
    "name": "idx_exam_papers_institution_id",
    "table": "exam_papers",
    "definition": "CREATE INDEX idx_exam_papers_institution_id ON public.exam_papers USING btree (institution_id)"
  },
  {
    "name": "idx_exam_papers_subject_id",
    "table": "exam_papers",
    "definition": "CREATE INDEX idx_exam_papers_subject_id ON public.exam_papers USING btree (subject_id)"
  },
  {
    "name": "favorites_pkey",
    "table": "favorites",
    "definition": "CREATE UNIQUE INDEX favorites_pkey ON public.favorites USING btree (id)"
  },
  {
    "name": "idx_favorites_exam_paper_id",
    "table": "favorites",
    "definition": "CREATE INDEX idx_favorites_exam_paper_id ON public.favorites USING btree (exam_paper_id)"
  },
  {
    "name": "idx_favorites_lesson_id",
    "table": "favorites",
    "definition": "CREATE INDEX idx_favorites_lesson_id ON public.favorites USING btree (lesson_id)"
  },
  {
    "name": "idx_favorites_student_id",
    "table": "favorites",
    "definition": "CREATE INDEX idx_favorites_student_id ON public.favorites USING btree (student_id)"
  },
  {
    "name": "institutions_pkey",
    "table": "institutions",
    "definition": "CREATE UNIQUE INDEX institutions_pkey ON public.institutions USING btree (id)"
  },
  {
    "name": "institutions_slug_key",
    "table": "institutions",
    "definition": "CREATE UNIQUE INDEX institutions_slug_key ON public.institutions USING btree (slug)"
  },
  {
    "name": "idx_lesson_progress_lesson_id",
    "table": "lesson_progress",
    "definition": "CREATE INDEX idx_lesson_progress_lesson_id ON public.lesson_progress USING btree (lesson_id)"
  },
  {
    "name": "lesson_progress_pkey",
    "table": "lesson_progress",
    "definition": "CREATE UNIQUE INDEX lesson_progress_pkey ON public.lesson_progress USING btree (id)"
  },
  {
    "name": "lesson_progress_student_id_lesson_id_key",
    "table": "lesson_progress",
    "definition": "CREATE UNIQUE INDEX lesson_progress_student_id_lesson_id_key ON public.lesson_progress USING btree (student_id, lesson_id)"
  },
  {
    "name": "idx_lessons_created_by",
    "table": "lessons",
    "definition": "CREATE INDEX idx_lessons_created_by ON public.lessons USING btree (created_by)"
  },
  {
    "name": "idx_lessons_institution_id",
    "table": "lessons",
    "definition": "CREATE INDEX idx_lessons_institution_id ON public.lessons USING btree (institution_id)"
  },
  {
    "name": "idx_lessons_subject_id",
    "table": "lessons",
    "definition": "CREATE INDEX idx_lessons_subject_id ON public.lessons USING btree (subject_id)"
  },
  {
    "name": "lessons_pkey",
    "table": "lessons",
    "definition": "CREATE UNIQUE INDEX lessons_pkey ON public.lessons USING btree (id)"
  },
  {
    "name": "lessons_public_curriculum_order_idx",
    "table": "lessons",
    "definition": "CREATE INDEX lessons_public_curriculum_order_idx ON public.lessons USING btree (subject_id, term, lesson_order, created_at DESC) WHERE (is_published = true)"
  },
  {
    "name": "platform_settings_pkey",
    "table": "platform_settings",
    "definition": "CREATE UNIQUE INDEX platform_settings_pkey ON public.platform_settings USING btree (id)"
  },
  {
    "name": "platform_usage_events_lesson_idx",
    "table": "platform_usage_events",
    "definition": "CREATE INDEX platform_usage_events_lesson_idx ON public.platform_usage_events USING btree (lesson_id) WHERE (lesson_id IS NOT NULL)"
  },
  {
    "name": "platform_usage_events_pkey",
    "table": "platform_usage_events",
    "definition": "CREATE UNIQUE INDEX platform_usage_events_pkey ON public.platform_usage_events USING btree (id)"
  },
  {
    "name": "platform_usage_events_type_created_idx",
    "table": "platform_usage_events",
    "definition": "CREATE INDEX platform_usage_events_type_created_idx ON public.platform_usage_events USING btree (event_type, created_at DESC)"
  },
  {
    "name": "platform_usage_events_user_type_idx",
    "table": "platform_usage_events",
    "definition": "CREATE INDEX platform_usage_events_user_type_idx ON public.platform_usage_events USING btree (user_id, event_type)"
  },
  {
    "name": "practice_answer_keys_pkey",
    "table": "practice_answer_keys",
    "definition": "CREATE UNIQUE INDEX practice_answer_keys_pkey ON public.practice_answer_keys USING btree (question_id)"
  },
  {
    "name": "practice_answers_attempt_idx",
    "table": "practice_attempt_answers",
    "definition": "CREATE INDEX practice_answers_attempt_idx ON public.practice_attempt_answers USING btree (attempt_id)"
  },
  {
    "name": "practice_attempt_answers_attempt_id_question_id_key",
    "table": "practice_attempt_answers",
    "definition": "CREATE UNIQUE INDEX practice_attempt_answers_attempt_id_question_id_key ON public.practice_attempt_answers USING btree (attempt_id, question_id)"
  },
  {
    "name": "practice_attempt_answers_pkey",
    "table": "practice_attempt_answers",
    "definition": "CREATE UNIQUE INDEX practice_attempt_answers_pkey ON public.practice_attempt_answers USING btree (id)"
  },
  {
    "name": "practice_attempt_answers_question_fk_idx",
    "table": "practice_attempt_answers",
    "definition": "CREATE INDEX practice_attempt_answers_question_fk_idx ON public.practice_attempt_answers USING btree (question_id)"
  },
  {
    "name": "practice_attempt_answers_reviewed_by_fk_idx",
    "table": "practice_attempt_answers",
    "definition": "CREATE INDEX practice_attempt_answers_reviewed_by_fk_idx ON public.practice_attempt_answers USING btree (reviewed_by)"
  },
  {
    "name": "practice_attempts_pkey",
    "table": "practice_attempts",
    "definition": "CREATE UNIQUE INDEX practice_attempts_pkey ON public.practice_attempts USING btree (id)"
  },
  {
    "name": "practice_attempts_student_date_idx",
    "table": "practice_attempts",
    "definition": "CREATE INDEX practice_attempts_student_date_idx ON public.practice_attempts USING btree (student_id, submitted_at DESC)"
  },
  {
    "name": "practice_questions_created_by_fk_idx",
    "table": "practice_questions",
    "definition": "CREATE INDEX practice_questions_created_by_fk_idx ON public.practice_questions USING btree (created_by)"
  },
  {
    "name": "practice_questions_institution_fk_idx",
    "table": "practice_questions",
    "definition": "CREATE INDEX practice_questions_institution_fk_idx ON public.practice_questions USING btree (institution_id)"
  },
  {
    "name": "practice_questions_lesson_fk_idx",
    "table": "practice_questions",
    "definition": "CREATE INDEX practice_questions_lesson_fk_idx ON public.practice_questions USING btree (lesson_id)"
  },
  {
    "name": "practice_questions_pkey",
    "table": "practice_questions",
    "definition": "CREATE UNIQUE INDEX practice_questions_pkey ON public.practice_questions USING btree (id)"
  },
  {
    "name": "practice_questions_published_filter_idx",
    "table": "practice_questions",
    "definition": "CREATE INDEX practice_questions_published_filter_idx ON public.practice_questions USING btree (subject_id, difficulty, created_at DESC) WHERE (status = 'published'::text)"
  },
  {
    "name": "practice_questions_reviewed_by_fk_idx",
    "table": "practice_questions",
    "definition": "CREATE INDEX practice_questions_reviewed_by_fk_idx ON public.practice_questions USING btree (reviewed_by)"
  },
  {
    "name": "practice_questions_skill_idx",
    "table": "practice_questions",
    "definition": "CREATE INDEX practice_questions_skill_idx ON public.practice_questions USING btree (subject_id, skill_code) WHERE (status = 'published'::text)"
  },
  {
    "name": "practice_questions_subject_fk_idx",
    "table": "practice_questions",
    "definition": "CREATE INDEX practice_questions_subject_fk_idx ON public.practice_questions USING btree (subject_id)"
  },
  {
    "name": "idx_profiles_institution_id",
    "table": "profiles",
    "definition": "CREATE INDEX idx_profiles_institution_id ON public.profiles USING btree (institution_id)"
  },
  {
    "name": "profiles_pkey",
    "table": "profiles",
    "definition": "CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)"
  },
  {
    "name": "profiles_username_lower_unique",
    "table": "profiles",
    "definition": "CREATE UNIQUE INDEX profiles_username_lower_unique ON public.profiles USING btree (lower(username)) WHERE (username IS NOT NULL)"
  },
  {
    "name": "review_cards_created_by_fk_idx",
    "table": "review_cards",
    "definition": "CREATE INDEX review_cards_created_by_fk_idx ON public.review_cards USING btree (created_by)"
  },
  {
    "name": "review_cards_lesson_fk_idx",
    "table": "review_cards",
    "definition": "CREATE INDEX review_cards_lesson_fk_idx ON public.review_cards USING btree (lesson_id)"
  },
  {
    "name": "review_cards_pkey",
    "table": "review_cards",
    "definition": "CREATE UNIQUE INDEX review_cards_pkey ON public.review_cards USING btree (id)"
  },
  {
    "name": "review_cards_published_subject_idx",
    "table": "review_cards",
    "definition": "CREATE INDEX review_cards_published_subject_idx ON public.review_cards USING btree (subject_id, created_at DESC) WHERE (status = 'published'::text)"
  },
  {
    "name": "review_cards_reviewed_by_fk_idx",
    "table": "review_cards",
    "definition": "CREATE INDEX review_cards_reviewed_by_fk_idx ON public.review_cards USING btree (reviewed_by)"
  },
  {
    "name": "review_cards_subject_fk_idx",
    "table": "review_cards",
    "definition": "CREATE INDEX review_cards_subject_fk_idx ON public.review_cards USING btree (subject_id)"
  },
  {
    "name": "role_permissions_pkey",
    "table": "role_permissions",
    "definition": "CREATE UNIQUE INDEX role_permissions_pkey ON public.role_permissions USING btree (id)"
  },
  {
    "name": "role_permissions_role_permission_scope_key",
    "table": "role_permissions",
    "definition": "CREATE UNIQUE INDEX role_permissions_role_permission_scope_key ON public.role_permissions USING btree (role, permission, scope)"
  },
  {
    "name": "review_schedule_due_idx",
    "table": "student_review_schedule",
    "definition": "CREATE INDEX review_schedule_due_idx ON public.student_review_schedule USING btree (student_id, due_at)"
  },
  {
    "name": "student_review_schedule_card_fk_idx",
    "table": "student_review_schedule",
    "definition": "CREATE INDEX student_review_schedule_card_fk_idx ON public.student_review_schedule USING btree (card_id)"
  },
  {
    "name": "student_review_schedule_pkey",
    "table": "student_review_schedule",
    "definition": "CREATE UNIQUE INDEX student_review_schedule_pkey ON public.student_review_schedule USING btree (student_id, card_id)"
  },
  {
    "name": "student_skill_mastery_pkey",
    "table": "student_skill_mastery",
    "definition": "CREATE UNIQUE INDEX student_skill_mastery_pkey ON public.student_skill_mastery USING btree (student_id, subject_id, skill_code)"
  },
  {
    "name": "student_skill_mastery_subject_fk_idx",
    "table": "student_skill_mastery",
    "definition": "CREATE INDEX student_skill_mastery_subject_fk_idx ON public.student_skill_mastery USING btree (subject_id)"
  },
  {
    "name": "student_study_plan_items_pkey",
    "table": "student_study_plan_items",
    "definition": "CREATE UNIQUE INDEX student_study_plan_items_pkey ON public.student_study_plan_items USING btree (id)"
  },
  {
    "name": "student_study_plan_items_source_attempt_fk_idx",
    "table": "student_study_plan_items",
    "definition": "CREATE INDEX student_study_plan_items_source_attempt_fk_idx ON public.student_study_plan_items USING btree (source_attempt_id)"
  },
  {
    "name": "student_study_plan_items_subject_fk_idx",
    "table": "student_study_plan_items",
    "definition": "CREATE INDEX student_study_plan_items_subject_fk_idx ON public.student_study_plan_items USING btree (subject_id)"
  },
  {
    "name": "study_plan_due_idx",
    "table": "student_study_plan_items",
    "definition": "CREATE INDEX study_plan_due_idx ON public.student_study_plan_items USING btree (student_id, status, due_at)"
  },
  {
    "name": "subjects_name_key",
    "table": "subjects",
    "definition": "CREATE UNIQUE INDEX subjects_name_key ON public.subjects USING btree (name)"
  },
  {
    "name": "subjects_pkey",
    "table": "subjects",
    "definition": "CREATE UNIQUE INDEX subjects_pkey ON public.subjects USING btree (id)"
  },
  {
    "name": "user_notifications_pkey",
    "table": "user_notifications",
    "definition": "CREATE UNIQUE INDEX user_notifications_pkey ON public.user_notifications USING btree (id)"
  },
  {
    "name": "user_notifications_user_created_idx",
    "table": "user_notifications",
    "definition": "CREATE INDEX user_notifications_user_created_idx ON public.user_notifications USING btree (user_id, created_at DESC)"
  }
]
```

## RLS policies

```json
[
  {
    "name": "Super admins can read AI conversation messages",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "ai_conversation_messages",
    "using": "is_super_admin()",
    "command": "SELECT"
  },
  {
    "name": "Users manage own AI conversation messages",
    "check": "((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL) AND (EXISTS ( SELECT 1\n   FROM ai_conversations c\n  WHERE ((c.id = ai_conversation_messages.conversation_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))))",
    "roles": [
      "authenticated"
    ],
    "table": "ai_conversation_messages",
    "using": "((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL) AND (EXISTS ( SELECT 1\n   FROM ai_conversations c\n  WHERE ((c.id = ai_conversation_messages.conversation_id) AND (c.user_id = ( SELECT auth.uid() AS uid))))))",
    "command": "ALL"
  },
  {
    "name": "Super admins can read AI conversations",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "ai_conversations",
    "using": "is_super_admin()",
    "command": "SELECT"
  },
  {
    "name": "Users manage own AI conversations",
    "check": "((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "roles": [
      "authenticated"
    ],
    "table": "ai_conversations",
    "using": "((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "command": "ALL"
  },
  {
    "name": "admins manage announcements by tenant",
    "check": "(is_super_admin() OR ((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id())))",
    "roles": [
      "public"
    ],
    "table": "announcements",
    "using": "(is_super_admin() OR ((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id())))",
    "command": "ALL"
  },
  {
    "name": "read published announcements by tenant",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "announcements",
    "using": "((is_published AND ((institution_id IS NULL) OR (institution_id = current_institution_id()))) OR is_super_admin() OR ((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id())))",
    "command": "SELECT"
  },
  {
    "name": "super admin read audit",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "audit_logs",
    "using": "is_super_admin()",
    "command": "SELECT"
  },
  {
    "name": "class_group_members_manage",
    "check": "can_manage_class_group(group_id)",
    "roles": [
      "authenticated"
    ],
    "table": "class_group_members",
    "using": "can_manage_class_group(group_id)",
    "command": "ALL"
  },
  {
    "name": "class_group_members_read",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "class_group_members",
    "using": "((user_id = ( SELECT auth.uid() AS uid)) OR is_class_group_member(group_id) OR can_manage_class_group(group_id))",
    "command": "SELECT"
  },
  {
    "name": "class_groups_delete_manager",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "class_groups",
    "using": "can_manage_class_group(id)",
    "command": "DELETE"
  },
  {
    "name": "class_groups_insert_teacher",
    "check": "((teacher_id = ( SELECT auth.uid() AS uid)) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id)) AND (( SELECT current_profile_role() AS current_profile_role) = ANY (ARRAY['teacher'::text, 'institution_admin'::text, 'super_admin'::text])))",
    "roles": [
      "authenticated"
    ],
    "table": "class_groups",
    "using": null,
    "command": "INSERT"
  },
  {
    "name": "class_groups_read_member",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "class_groups",
    "using": "(is_class_group_member(id) OR is_super_admin() OR ((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id())))",
    "command": "SELECT"
  },
  {
    "name": "class_groups_update_manager",
    "check": "can_manage_class_group(id)",
    "roles": [
      "authenticated"
    ],
    "table": "class_groups",
    "using": "can_manage_class_group(id)",
    "command": "UPDATE"
  },
  {
    "name": "class_messages_edit_own",
    "check": "((sender_id = ( SELECT auth.uid() AS uid)) AND is_class_group_member(group_id))",
    "roles": [
      "authenticated"
    ],
    "table": "class_messages",
    "using": "((sender_id = ( SELECT auth.uid() AS uid)) AND (created_at > (now() - '00:15:00'::interval)) AND is_class_group_member(group_id))",
    "command": "UPDATE"
  },
  {
    "name": "class_messages_read_member",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "class_messages",
    "using": "(is_class_group_member(group_id) AND (deleted_at IS NULL))",
    "command": "SELECT"
  },
  {
    "name": "class_messages_send_member",
    "check": "((sender_id = ( SELECT auth.uid() AS uid)) AND is_class_group_member(group_id) AND ((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 4000)))",
    "roles": [
      "authenticated"
    ],
    "table": "class_messages",
    "using": null,
    "command": "INSERT"
  },
  {
    "name": "Only super admins manage contact channels",
    "check": "is_super_admin()",
    "roles": [
      "authenticated"
    ],
    "table": "contact_channels",
    "using": "is_super_admin()",
    "command": "ALL"
  },
  {
    "name": "Public can view active contact channels",
    "check": null,
    "roles": [
      "anon",
      "authenticated"
    ],
    "table": "contact_channels",
    "using": "((is_active = true) OR is_super_admin())",
    "command": "SELECT"
  },
  {
    "name": "users manage own enrollments",
    "check": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "roles": [
      "public"
    ],
    "table": "enrollments",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "command": "ALL"
  },
  {
    "name": "users read own enrollments",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "enrollments",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "command": "SELECT"
  },
  {
    "name": "admins manage exams by tenant",
    "check": "(is_super_admin() OR ((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id()) AND (exam_type <> 'BEM'::text)))",
    "roles": [
      "public"
    ],
    "table": "exam_papers",
    "using": "(is_super_admin() OR ((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id()) AND (exam_type <> 'BEM'::text)))",
    "command": "ALL"
  },
  {
    "name": "read published exams by tenant",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "exam_papers",
    "using": "((is_published AND ((exam_type <> 'BEM'::text) OR ((verification_status = 'verified'::text) AND (is_official = true))) AND ((institution_id IS NULL) OR (institution_id = current_institution_id()))) OR is_super_admin() OR ((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id())))",
    "command": "SELECT"
  },
  {
    "name": "users manage own favorites",
    "check": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "roles": [
      "public"
    ],
    "table": "favorites",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "command": "ALL"
  },
  {
    "name": "active institutions readable",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "institutions",
    "using": "(is_active OR is_super_admin())",
    "command": "SELECT"
  },
  {
    "name": "super admin manage institutions",
    "check": "is_super_admin()",
    "roles": [
      "public"
    ],
    "table": "institutions",
    "using": "is_super_admin()",
    "command": "ALL"
  },
  {
    "name": "users manage own progress",
    "check": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "roles": [
      "public"
    ],
    "table": "lesson_progress",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "command": "ALL"
  },
  {
    "name": "read published global or tenant lessons",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "lessons",
    "using": "((is_published AND ((institution_id IS NULL) OR (institution_id = ( SELECT current_institution_id() AS current_institution_id)))) OR (created_by = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "command": "SELECT"
  },
  {
    "name": "scoped lesson updates",
    "check": "(( SELECT is_super_admin() AS is_super_admin) OR ((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "roles": [
      "public"
    ],
    "table": "lessons",
    "using": "(( SELECT is_super_admin() AS is_super_admin) OR ((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "command": "UPDATE"
  },
  {
    "name": "super admin deletes lessons only",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "lessons",
    "using": "is_super_admin()",
    "command": "DELETE"
  },
  {
    "name": "teachers create tenant lessons",
    "check": "(( SELECT is_super_admin() AS is_super_admin) OR ((( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (created_by = ( SELECT auth.uid() AS uid)) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "roles": [
      "authenticated"
    ],
    "table": "lessons",
    "using": null,
    "command": "INSERT"
  },
  {
    "name": "public read platform settings",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "platform_settings",
    "using": "true",
    "command": "SELECT"
  },
  {
    "name": "super admin manage settings",
    "check": "is_super_admin()",
    "roles": [
      "public"
    ],
    "table": "platform_settings",
    "using": "is_super_admin()",
    "command": "ALL"
  },
  {
    "name": "platform_usage_events_insert_own_lesson_view",
    "check": "((user_id = ( SELECT auth.uid() AS uid)) AND (event_type = 'lesson_view'::text) AND (lesson_id IS NOT NULL) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "roles": [
      "authenticated"
    ],
    "table": "platform_usage_events",
    "using": null,
    "command": "INSERT"
  },
  {
    "name": "platform_usage_events_select_super_admin",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "platform_usage_events",
    "using": "(EXISTS ( SELECT 1\n   FROM profiles p\n  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'super_admin'::text) AND (p.is_active = true))))",
    "command": "SELECT"
  },
  {
    "name": "practice_answers_read_own",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "practice_attempt_answers",
    "using": "(EXISTS ( SELECT 1\n   FROM practice_attempts a\n  WHERE ((a.id = practice_attempt_answers.attempt_id) AND ((a.student_id = ( SELECT auth.uid() AS uid)) OR can_review_student_practice(a.student_id)))))",
    "command": "SELECT"
  },
  {
    "name": "practice_attempts_read_own",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "practice_attempts",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR can_review_student_practice(student_id))",
    "command": "SELECT"
  },
  {
    "name": "practice_questions_delete_scope",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "practice_questions",
    "using": "(( SELECT is_super_admin() AS is_super_admin) OR ((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "command": "DELETE"
  },
  {
    "name": "practice_questions_insert_scope",
    "check": "(( SELECT is_super_admin() AS is_super_admin) OR ((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id)) AND (status = ANY (ARRAY['draft'::text, 'review'::text]))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id)) AND (status = ANY (ARRAY['draft'::text, 'review'::text]))))",
    "roles": [
      "authenticated"
    ],
    "table": "practice_questions",
    "using": null,
    "command": "INSERT"
  },
  {
    "name": "practice_questions_select_scope",
    "check": null,
    "roles": [
      "anon",
      "authenticated"
    ],
    "table": "practice_questions",
    "using": "(((status = 'published'::text) AND ((institution_id IS NULL) OR (institution_id = ( SELECT current_institution_id() AS current_institution_id)))) OR ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT is_super_admin() AS is_super_admin) OR ((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))))",
    "command": "SELECT"
  },
  {
    "name": "practice_questions_update_scope",
    "check": "(( SELECT is_super_admin() AS is_super_admin) OR ((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id)) AND (status = ANY (ARRAY['draft'::text, 'review'::text]))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id)) AND (status = ANY (ARRAY['draft'::text, 'review'::text]))))",
    "roles": [
      "authenticated"
    ],
    "table": "practice_questions",
    "using": "(( SELECT is_super_admin() AS is_super_admin) OR ((created_by = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) = 'teacher'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "command": "UPDATE"
  },
  {
    "name": "institution admins update scoped learners",
    "check": "((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id()) AND (role = ANY (ARRAY['student'::text, 'teacher'::text])))",
    "roles": [
      "public"
    ],
    "table": "profiles",
    "using": "((current_profile_role() = 'institution_admin'::text) AND (institution_id = current_institution_id()) AND (role = ANY (ARRAY['student'::text, 'teacher'::text])))",
    "command": "UPDATE"
  },
  {
    "name": "profiles_update_own_name",
    "check": "((id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "roles": [
      "authenticated"
    ],
    "table": "profiles",
    "using": "((id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "command": "UPDATE"
  },
  {
    "name": "read own or scoped profiles",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "profiles",
    "using": "((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin) OR ((( SELECT current_profile_role() AS current_profile_role) = 'institution_admin'::text) AND (institution_id = ( SELECT current_institution_id() AS current_institution_id))))",
    "command": "SELECT"
  },
  {
    "name": "super admin manage profiles",
    "check": "is_super_admin()",
    "roles": [
      "public"
    ],
    "table": "profiles",
    "using": "is_super_admin()",
    "command": "ALL"
  },
  {
    "name": "review_cards_delete_super_admin",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "review_cards",
    "using": "is_super_admin()",
    "command": "DELETE"
  },
  {
    "name": "review_cards_insert_super_admin",
    "check": "is_super_admin()",
    "roles": [
      "authenticated"
    ],
    "table": "review_cards",
    "using": null,
    "command": "INSERT"
  },
  {
    "name": "review_cards_select_scope",
    "check": null,
    "roles": [
      "anon",
      "authenticated"
    ],
    "table": "review_cards",
    "using": "((status = 'published'::text) OR ((( SELECT auth.uid() AS uid) IS NOT NULL) AND ( SELECT is_super_admin() AS is_super_admin)))",
    "command": "SELECT"
  },
  {
    "name": "review_cards_update_super_admin",
    "check": "is_super_admin()",
    "roles": [
      "authenticated"
    ],
    "table": "review_cards",
    "using": "is_super_admin()",
    "command": "UPDATE"
  },
  {
    "name": "permissions visible to signed in",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "role_permissions",
    "using": "true",
    "command": "SELECT"
  },
  {
    "name": "super admin manage permissions",
    "check": "is_super_admin()",
    "roles": [
      "public"
    ],
    "table": "role_permissions",
    "using": "is_super_admin()",
    "command": "ALL"
  },
  {
    "name": "review_schedule_read_own",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "student_review_schedule",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "command": "SELECT"
  },
  {
    "name": "skill_mastery_read_own",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "student_skill_mastery",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "command": "SELECT"
  },
  {
    "name": "study_plan_read_own",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "student_study_plan_items",
    "using": "((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin))",
    "command": "SELECT"
  },
  {
    "name": "subjects readable",
    "check": null,
    "roles": [
      "public"
    ],
    "table": "subjects",
    "using": "(is_active OR is_super_admin())",
    "command": "SELECT"
  },
  {
    "name": "super admin manage subjects",
    "check": "is_super_admin()",
    "roles": [
      "public"
    ],
    "table": "subjects",
    "using": "is_super_admin()",
    "command": "ALL"
  },
  {
    "name": "notifications_read_own",
    "check": null,
    "roles": [
      "authenticated"
    ],
    "table": "user_notifications",
    "using": "((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "command": "SELECT"
  },
  {
    "name": "notifications_update_own",
    "check": "((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "roles": [
      "authenticated"
    ],
    "table": "user_notifications",
    "using": "((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT current_profile_role() AS current_profile_role) IS NOT NULL))",
    "command": "UPDATE"
  }
]
```

## Functions (signature, owner, SECURITY DEFINER, search_path and ACL)

```json
[
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_create_practice_question(jsonb)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_create_review_card(jsonb)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_delete_vault_secrets(uuid[])",
    "search_path": "search_path=pg_catalog, vault",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_reject_bem_exam(uuid,text)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_review_practice_question(uuid,boolean)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_review_review_card(uuid,boolean)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_set_ai_key_permission(uuid,boolean)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_set_profile(uuid,text,uuid,boolean)",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_student_deletion_data(uuid)",
    "search_path": "search_path=pg_catalog, public, storage",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "admin_verify_bem_exam(uuid,boolean)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "ai_consume_provider_quota(uuid)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "ai_create_provider_secret(text,text)",
    "search_path": "search_path=pg_catalog, vault",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "ai_read_provider_secret(uuid)",
    "search_path": "search_path=pg_catalog, vault",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "ai_update_provider_secret(uuid,text,text)",
    "search_path": "search_path=pg_catalog, vault",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "bootstrap_profile()",
    "search_path": "search_path=public, private",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "can_manage_class_group(uuid)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "can_manage_institution(uuid)",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "can_review_student_practice(uuid)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "complete_study_plan_item(uuid)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "consume_superadmin_bootstrap(text)",
    "search_path": "search_path=public, private, extensions",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "consume_username_auth_rate_limit(text,text,integer,integer)",
    "search_path": "search_path=public, private",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "create_class_group(text,uuid,text)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres,anon=X/postgres}",
    "owner": "postgres",
    "signature": "current_institution_id()",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres,anon=X/postgres}",
    "owner": "postgres",
    "signature": "current_profile_role()",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "deactivate_class_group(uuid)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "get_admin_usage_metrics()",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "institution_admin_assign_profile(uuid,text,boolean)",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "is_class_group_member(uuid)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres,anon=X/postgres}",
    "owner": "postgres",
    "signature": "is_super_admin()",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "join_class_group(text)",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "notify_class_group_message()",
    "search_path": "search_path=public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "reactivate_class_group(uuid)",
    "search_path": "search_path=pg_catalog, public",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "review_practice_answer(uuid,numeric,text)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "review_practice_card(uuid,smallint)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  },
  {
    "acl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
    "owner": "postgres",
    "signature": "submit_practice_attempt(jsonb,text)",
    "search_path": "search_path=public, pg_temp",
    "security_definer": true
  }
]
```

## Triggers

```json
[
  {
    "name": "class_message_notification",
    "event": "INSERT",
    "table": "class_messages",
    "action": "EXECUTE FUNCTION notify_class_group_message()"
  }
]
```
