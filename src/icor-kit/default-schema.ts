/* ICOR kit 1.15.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* The schema the ICOR kit falls back on when a vault has none: _System/schema.json of ICOR for Life 3.0, made by
 * node kit/sync.mjs --schema-from <schema.json>. Data only; read it through defaultSchema(). */
export const DEFAULT_SCHEMA: unknown = {
  "$comment": "The structure of an ICOR for Life folder: every type of note, where it lives, its fields, the values a field allows and which types its links point to. Plugins, scripts, skills and any AI read this one file. Change the structure here first. Colours: a type's `color` names a key of `palette`; a folder wears its stage's colour, and a type's own folder (its `folder`) wears its type's colour. A type's `labels` gives the words shown for a field's values (a project's `status: active` reads Started); `optional_when` names a required field a note may leave empty while another field has one of the listed values (a draft project may have no goal yet). A type's `quick` lists the fields shown while writing, two or three at most: the properties ICOR Objects offers on an object made inline in a note, the rest stay in the Properties panel. `shared` names the fields any type may carry without listing them: `from` links to the note an object was made in (a line of a daily note turned into an object), written by ICOR Objects, never required. A person's or company's `image` links to a picture in 10 Files/Images (their photo, a logo): ICOR Objects and the other plugins show it as the note's avatar wherever its type's icon would be (round for a person, a rounded square for a company); without one they show the type's icon.",
  "schema": 1,
  "common": [
    "type",
    "created",
    "tags"
  ],
  "shared": [
    "from"
  ],
  "folders": {
    "00 Inbox": "scans (Scanner Inbox/) and anything not yet sorted",
    "01 Daily Notes": "your raw writing: one note a day and quick scratch notes; never edited by an AI",
    "02 Journal": "your journal entries, by date",
    "03 My Life": "the map of your life: Key Elements, Goals, Projects, Topics, Habits",
    "04 Notes": "your knowledge: ideas, outlines, drafts, documents, meetings, highlights",
    "05 Contacts": "people and companies",
    "06 Sources": "what others made: one source note per book, article, video, podcast, post or paper, with your highlights",
    "07 Planner": "tasks synced from your task apps by the Planner plugin",
    "08 Workbench": "work in progress: one dated folder per piece of work, anything goes inside; finished work moves to Done/",
    "09 AI": "your AI's own folder: how it works here (Skills/), what it learned (Memory.md), what it did (Log/), the weekly reviews (Reviews/), your bots (Bots/) and every conversation (Conversations/)",
    "10 Files": "files only (Images/, Videos/, Audio/, Documents/, by extension as `files` says), embedded from notes",
    "11 Databases": "Objects.base (every object, a view per type), and data too large or row-shaped for notes; no notes"
  },
  "files": {
    "$comment": "Where a file goes inside 10 Files, by its extension. An AI, the guard (_System/Tools/guard-paths.py) and the ICOR Objects plugin all follow this map; a file whose extension is not here goes to 00 Inbox.",
    "Images": {
      "what": "pictures, screenshots, photos, drawings",
      "extensions": [
        "png",
        "jpg",
        "jpeg",
        "gif",
        "webp",
        "heic",
        "heif",
        "avif",
        "svg",
        "bmp",
        "tif",
        "tiff"
      ]
    },
    "Videos": {
      "what": "screen recordings, clips you filmed, recordings of calls and talks",
      "extensions": [
        "mp4",
        "mov",
        "m4v",
        "webm",
        "mkv",
        "avi"
      ]
    },
    "Audio": {
      "what": "voice memos, recordings, sounds",
      "extensions": [
        "mp3",
        "m4a",
        "wav",
        "aac",
        "flac",
        "ogg",
        "opus",
        "aif",
        "aiff",
        "caf"
      ]
    },
    "Documents": {
      "what": "PDFs, office files, e-books, spreadsheets you keep",
      "extensions": [
        "pdf",
        "doc",
        "docx",
        "xls",
        "xlsx",
        "ppt",
        "pptx",
        "odt",
        "ods",
        "odp",
        "rtf",
        "pages",
        "numbers",
        "key",
        "epub",
        "txt",
        "csv"
      ]
    }
  },
  "stages": {
    "input": {
      "label": "Input",
      "color": "#5271FC",
      "folders": [
        "00 Inbox",
        "01 Daily Notes",
        "02 Journal"
      ]
    },
    "control": {
      "label": "Control",
      "color": "#52F49A",
      "folders": [
        "03 My Life",
        "04 Notes",
        "05 Contacts",
        "06 Sources",
        "10 Files",
        "11 Databases"
      ]
    },
    "output": {
      "label": "Output",
      "color": "#FD63FF",
      "folders": [
        "07 Planner",
        "08 Workbench"
      ]
    },
    "refine": {
      "label": "Refine",
      "color": "#F8A73E",
      "folders": [
        "09 AI"
      ],
      "about": "09 AI: what your AI did (Log), what it learned (Memory.md) and the weekly reviews (Reviews); the plugins (ICOR Agents, Connect, Focus) refine too"
    }
  },
  "palette": {
    "input": "#5271FC",
    "control": "#52F49A",
    "output": "#FD63FF",
    "refine": "#F8A73E",
    "teams": "#8863F3"
  },
  "my_life": [
    "key-element",
    "goal",
    "project",
    "topic",
    "habit"
  ],
  "worlds": {
    "inner": "04 Notes",
    "outer": "06 Sources"
  },
  "types": {
    "capture": {
      "label": "Capture",
      "description": "Older clips from the Outer World inbox, before sources had their own room.",
      "folder": "00 Inbox/Outer World",
      "template": null,
      "icon": "inbox",
      "color": "input",
      "owner": "you",
      "required": [
        "captured",
        "source_url"
      ],
      "fields": [
        "author",
        "captured",
        "created",
        "my_thought",
        "processed",
        "processed_into",
        "processed_summary",
        "published",
        "source_url",
        "tags"
      ],
      "values": {},
      "links": {}
    },
    "company": {
      "label": "Company",
      "description": "One company or organisation.",
      "folder": "05 Contacts/Companies",
      "template": "company.md",
      "icon": "building-2",
      "color": "control",
      "owner": "you",
      "required": [
        "name"
      ],
      "fields": [
        "created",
        "industry",
        "name",
        "image",
        "people",
        "tags",
        "website",
        "location"
      ],
      "quick": [
        "people",
        "industry"
      ],
      "values": {},
      "links": {
        "people": {
          "to": "person",
          "many": true
        }
      }
    },
    "document": {
      "label": "Document",
      "description": "A note with a file attached (a contract, an invoice, an ID); the file lives in 10 Files/Documents.",
      "folder": "04 Notes",
      "template": "document.md",
      "icon": "file-badge",
      "color": "control",
      "owner": "you",
      "required": [
        "doc_type",
        "source_file"
      ],
      "fields": [
        "amount",
        "companies",
        "created",
        "currency",
        "doc_type",
        "expiry_date",
        "issued_on",
        "key_elements",
        "people",
        "preview_image",
        "processed",
        "processed_into",
        "processed_summary",
        "projects",
        "source_file",
        "tags",
        "topics"
      ],
      "quick": [
        "doc_type",
        "people",
        "projects"
      ],
      "values": {
        "doc_type": [
          "contract",
          "invoice",
          "receipt",
          "id",
          "certificate",
          "statement",
          "letter",
          "manual",
          "other",
          "report"
        ]
      },
      "links": {
        "projects": {
          "to": "project",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        },
        "topics": {
          "to": "topic",
          "many": true
        },
        "people": {
          "to": "person",
          "many": true
        },
        "companies": {
          "to": "company",
          "many": true
        }
      }
    },
    "video": {
      "label": "Video",
      "description": "A video you keep: a screen recording, a clip you filmed, a recording of a call or a talk. The file lives in 10 Files/Videos; this note says what it is, when it was recorded and who and what it is about, and links to the file in source_file. A video someone else published (a YouTube video, a course lesson) is a source in 06 Sources instead.",
      "folder": "04 Notes/Videos",
      "template": "video.md",
      "icon": "film",
      "color": "control",
      "owner": "you",
      "required": [
        "video_type",
        "source_file"
      ],
      "fields": [
        "created",
        "video_type",
        "source_file",
        "recorded_on",
        "duration",
        "preview_image",
        "people",
        "companies",
        "projects",
        "key_elements",
        "topics",
        "tags"
      ],
      "quick": [
        "video_type",
        "people",
        "projects"
      ],
      "values": {
        "video_type": [
          "screen-recording",
          "clip",
          "call",
          "talk",
          "tutorial",
          "other"
        ]
      },
      "links": {
        "people": {
          "to": "person",
          "many": true
        },
        "companies": {
          "to": "company",
          "many": true
        },
        "projects": {
          "to": "project",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        },
        "topics": {
          "to": "topic",
          "many": true
        }
      }
    },
    "artifact": {
      "label": "Artifact",
      "description": "A page a bot made on request: a dashboard, a small website, a mockup, an explainer or a chart. One self-contained page (CSS and JavaScript inline, nothing from the web) in a folder with its note; the note says what it is for and links to what it serves. It opens in the system browser. Only the pieces worth keeping are filed here; a throwaway mockup stays in the Workbench.",
      "folder": "04 Notes/Artifacts",
      "template": "artifact.md",
      "icon": "app-window",
      "color": "control",
      "owner": "ai",
      "required": [
        "artifact_type",
        "entry"
      ],
      "fields": [
        "created",
        "artifact_type",
        "entry",
        "made_by",
        "version",
        "status",
        "projects",
        "key_elements",
        "topics",
        "preview_image",
        "tags"
      ],
      "values": {
        "artifact_type": [
          "dashboard",
          "website",
          "mockup",
          "explainer",
          "chart",
          "other"
        ],
        "status": [
          "draft",
          "final",
          "retired"
        ]
      },
      "links": {
        "made_by": {
          "to": "bot",
          "many": false
        },
        "projects": {
          "to": "project",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        },
        "topics": {
          "to": "topic",
          "many": true
        }
      },
      "path": "<Title>/<Title>.md"
    },
    "handwriting": {
      "label": "Handwritten note",
      "description": "Something you wrote or drew by hand in ICOR Handwriting: a notebook page or a canvas. It lands in 00 Inbox and waits to be processed, by hand or by your AI (the text goes under ## AI Expansion, your strokes stay as they are), then it is linked as context or archived here. The strokes are an SVG in 10 Files/Images/Handwriting.",
      "folder": "04 Notes/Handwriting",
      "template": "handwriting.md",
      "icon": "pen-line",
      "color": "input",
      "owner": "you",
      "required": [
        "ink_file",
        "ink_mode"
      ],
      "fields": [
        "created",
        "ink_file",
        "ink_mode",
        "key_elements",
        "paper",
        "paper_size",
        "people",
        "processed",
        "processed_into",
        "processed_summary",
        "projects",
        "tags",
        "topics"
      ],
      "quick": [
        "projects",
        "topics"
      ],
      "values": {
        "ink_mode": [
          "notebook",
          "canvas"
        ],
        "paper": [
          "blank",
          "lines",
          "grid",
          "dots",
          "margin",
          "cornell",
          "isometric",
          "music"
        ]
      },
      "links": {
        "projects": {
          "to": "project",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        },
        "topics": {
          "to": "topic",
          "many": true
        },
        "people": {
          "to": "person",
          "many": true
        }
      }
    },
    "goal": {
      "label": "Goal",
      "description": "An outcome you want, anchored in one of your Key Elements and carried by Projects and Habits.",
      "folder": "03 My Life/Goals",
      "template": "goal.md",
      "icon": "target",
      "color": "refine",
      "owner": "you",
      "required": [
        "status"
      ],
      "fields": [
        "created",
        "key_elements",
        "status",
        "tags",
        "target_date"
      ],
      "quick": [
        "key_elements",
        "target_date"
      ],
      "values": {
        "status": [
          "not-achieved",
          "achieved"
        ]
      },
      "links": {
        "key_elements": {
          "to": "key-element",
          "many": true
        }
      }
    },
    "habit": {
      "label": "Habit",
      "description": "A recurring rhythm with a cadence that carries your Goals. What you know about it lives here: why it matters, what counts as done, how it is going. Its check-ins are in the note too: the Check-ins table at its end, a row a day, newest first, which the Planner adds to.",
      "folder": "03 My Life/Habits",
      "template": "habit.md",
      "icon": "repeat",
      "color": "output",
      "owner": "you",
      "required": [],
      "fields": [
        "cadence",
        "cadence_days",
        "created",
        "goals",
        "key_elements",
        "month_day",
        "name",
        "started_on",
        "status",
        "tags"
      ],
      "quick": [
        "cadence",
        "goals"
      ],
      "values": {
        "status": [
          "active",
          "paused",
          "abandoned"
        ],
        "cadence": [
          "daily",
          "weekdays",
          "weekly",
          "monthly"
        ],
        "cadence_days": [
          "mon",
          "tue",
          "wed",
          "thu",
          "fri",
          "sat",
          "sun"
        ]
      },
      "links": {
        "goals": {
          "to": "goal",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        }
      }
    },
    "icor-reflection": {
      "label": "Icor reflection",
      "description": "",
      "folder": null,
      "template": null,
      "icon": null,
      "color": "control",
      "owner": "plugin",
      "required": [
        "category",
        "myicor_id",
        "reflected_at"
      ],
      "fields": [
        "category",
        "created",
        "myicor_id",
        "pinned",
        "quality_score",
        "reflected_at",
        "synced_at",
        "tags"
      ],
      "values": {},
      "links": {}
    },
    "journal": {
      "label": "Journal",
      "description": "Something that happened or was thought, written on purpose, with a date: interaction, note, thought or milestone.",
      "folder": "02 Journal",
      "template": "journal.md",
      "icon": "book-heart",
      "color": "input",
      "owner": "you",
      "required": [
        "date",
        "journal_type"
      ],
      "fields": [
        "title",
        "created",
        "date",
        "journal_type",
        "key_element",
        "linked_people",
        "linked_projects",
        "linked_topics",
        "mood",
        "pinned",
        "source",
        "tags"
      ],
      "quick": [
        "key_element",
        "linked_people",
        "journal_type"
      ],
      "values": {
        "journal_type": [
          "interaction",
          "note",
          "thought",
          "milestone"
        ],
        "mood": [
          "Great",
          "Good",
          "Okay",
          "Low",
          "Rough"
        ]
      },
      "links": {
        "linked_people": {
          "to": "person",
          "many": true
        },
        "linked_topics": {
          "to": "topic",
          "many": true
        },
        "linked_projects": {
          "to": "project",
          "many": true
        },
        "key_element": {
          "to": "key-element",
          "many": false
        }
      },
      "path": "YYYY/MM/YYYY-MM-DD_<slug>.md",
      "sections": [
        "## Original Text",
        "## AI Expansion"
      ]
    },
    "key-element": {
      "label": "Key Element",
      "description": "A big area of your life (Health, Family, Work, Finances).",
      "folder": "03 My Life/Key Elements",
      "template": "key-element.md",
      "icon": "gem",
      "color": "control",
      "owner": "you",
      "required": [],
      "fields": [
        "created",
        "goals",
        "people",
        "tags"
      ],
      "quick": [
        "goals",
        "people"
      ],
      "values": {},
      "links": {
        "people": {
          "to": "person",
          "many": true
        },
        "goals": {
          "to": "goal",
          "many": true
        }
      }
    },
    "note": {
      "label": "Note",
      "description": "Your knowledge about one subject: an idea, an outline, meeting notes, a draft. What someone else made is a source in 06 Sources.",
      "folder": "04 Notes",
      "template": "note.md",
      "icon": "file-text",
      "color": "control",
      "owner": "you",
      "required": [
        "note_type"
      ],
      "fields": [
        "ai_summary",
        "audio_retained",
        "companies",
        "created",
        "idea_status",
        "key_elements",
        "note_type",
        "people",
        "projects",
        "source_url",
        "tags",
        "topics",
        "transcribed_by",
        "transcript"
      ],
      "quick": [
        "projects",
        "topics"
      ],
      "values": {
        "note_type": [
          "idea",
          "outline",
          "meeting",
          "draft",
          "other"
        ],
        "idea_status": [
          "open",
          "promoted",
          "parked",
          "dropped"
        ]
      },
      "links": {
        "projects": {
          "to": "project",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        },
        "topics": {
          "to": "topic",
          "many": true
        },
        "people": {
          "to": "person",
          "many": true
        },
        "companies": {
          "to": "company",
          "many": true
        }
      }
    },
    "pdf-highlight": {
      "label": "Pdf highlight",
      "description": "A passage you highlighted in a PDF, written by ICOR PDF Annotation into 04 Notes/Highlights. source_file links to the PDF; document links to the note that holds that PDF: a document in 04 Notes or a source in 06 Sources, whichever has the PDF in its source_file.",
      "folder": null,
      "template": null,
      "icon": null,
      "color": "control",
      "owner": "plugin",
      "required": [
        "anchor",
        "color",
        "created",
        "cssclasses",
        "highlight_id",
        "page",
        "rects",
        "source_file"
      ],
      "fields": [
        "anchor",
        "canvases",
        "color",
        "created",
        "cssclasses",
        "document",
        "highlight_id",
        "image",
        "linked_notes",
        "page",
        "quote",
        "rects",
        "selection",
        "source_file",
        "tags"
      ],
      "values": {
        "anchor": [
          "selection",
          "rect"
        ]
      },
      "links": {}
    },
    "person": {
      "label": "Person",
      "description": "One person you know: their properties (role, relation, email). The story lives in journal entries that link to them.",
      "folder": "05 Contacts/People",
      "template": "person.md",
      "icon": "user",
      "color": "control",
      "owner": "you",
      "required": [
        "name"
      ],
      "fields": [
        "aliases",
        "birthday",
        "companies",
        "created",
        "email",
        "last_contact",
        "name",
        "image",
        "next_action",
        "relation",
        "role",
        "tags",
        "phone",
        "location"
      ],
      "quick": [
        "companies",
        "relation"
      ],
      "values": {
        "relation": [
          "family",
          "partner",
          "friend",
          "colleague",
          "client",
          "member",
          "service-provider",
          "other"
        ]
      },
      "links": {
        "companies": {
          "to": "company",
          "many": true
        }
      }
    },
    "planner-item": {
      "label": "Task",
      "description": "One thing to do, as a note: your own tasks and the ones from your task apps. The Planner plans them on your week, shows each as a task page, and keeps the ones from other apps in step.",
      "folder": null,
      "template": null,
      "icon": "square-check",
      "color": "output",
      "owner": "plugin",
      "required": [
        "external_id",
        "priority",
        "source",
        "status",
        "title"
      ],
      "fields": [
        "created",
        "created_at",
        "done_at",
        "done_here",
        "done_local",
        "due",
        "due_string",
        "duration_minutes",
        "external_id",
        "kind",
        "last_completed_due",
        "linked_note",
        "occurrences",
        "parent_id",
        "planned_day",
        "planned_half",
        "planned_order",
        "priority",
        "recurring",
        "reopen_pending",
        "source",
        "source_status",
        "speedy_block",
        "status",
        "synced_at",
        "tags",
        "title",
        "url",
        "weekly_goal"
      ],
      "values": {
        "status": [
          "open",
          "done"
        ],
        "kind": [
          "task",
          "speedy"
        ]
      },
      "links": {}
    },
    "planner-routine": {
      "label": "Routine",
      "description": "A block of steps you do on set days at a set time, like a morning start. The Planner puts it on your days, ticks its steps and shows each routine as a page with a calendar of how it went.",
      "folder": null,
      "template": null,
      "icon": "list-checks",
      "color": "output",
      "owner": "plugin",
      "required": [
        "active",
        "end",
        "name",
        "routine_type",
        "start",
        "weekdays"
      ],
      "fields": [
        "active",
        "created",
        "created_at",
        "end",
        "name",
        "routine_type",
        "speedies",
        "start",
        "tags",
        "weekdays"
      ],
      "values": {
        "routine_type": [
          "morning",
          "afternoon",
          "evening"
        ],
        "active": [
          "true",
          "false"
        ],
        "speedies": [
          "true",
          "false"
        ]
      },
      "links": {}
    },
    "planner-week": {
      "label": "Planner week",
      "description": "",
      "folder": null,
      "template": null,
      "icon": null,
      "color": "output",
      "owner": "plugin",
      "required": [
        "week"
      ],
      "fields": [
        "created",
        "created_at",
        "tags",
        "week"
      ],
      "values": {},
      "links": {}
    },
    "project": {
      "label": "Project",
      "description": "Work with an end that serves a goal. Every project names its goal; a draft (an idea not started yet) may wait for one.",
      "folder": "03 My Life/Projects",
      "template": "project.md",
      "icon": "folder-kanban",
      "color": "teams",
      "owner": "you",
      "required": [
        "goal",
        "status"
      ],
      "fields": [
        "created",
        "end_date",
        "external_links",
        "focus_rank",
        "goal",
        "key_elements",
        "start_date",
        "status",
        "tags"
      ],
      "quick": [
        "goal",
        "key_elements"
      ],
      "values": {
        "status": [
          "draft",
          "active",
          "paused",
          "done",
          "dropped"
        ]
      },
      "labels": {
        "status": {
          "draft": "Draft",
          "active": "Started",
          "paused": "Paused",
          "done": "Finished",
          "dropped": "Dropped"
        }
      },
      "optional_when": {
        "goal": {
          "status": [
            "draft"
          ]
        }
      },
      "links": {
        "goal": {
          "to": "goal",
          "many": false
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        }
      }
    },
    "scratchpad": {
      "label": "Scratchpad",
      "description": "Your raw writing for one day, or a quick scratch note. Never edited or marked by an AI.",
      "folder": "01 Daily Notes",
      "template": null,
      "icon": "notebook-pen",
      "color": "input",
      "owner": "you",
      "required": [
        "date"
      ],
      "fields": [
        "created",
        "date",
        "processed",
        "processed_into",
        "processed_summary",
        "session_ids",
        "source",
        "tags"
      ],
      "values": {},
      "links": {},
      "path": "YYYY/MM/YYYY-MM-DD.md"
    },
    "topic": {
      "label": "Topic",
      "description": "A subject you follow over time. Up to three are in focus for a quarter (`in_focus`, chosen in the quarterly review).",
      "folder": "03 My Life/Topics",
      "template": "topic.md",
      "icon": "hash",
      "color": "control",
      "owner": "you",
      "required": [],
      "fields": [
        "created",
        "in_focus",
        "related_topics",
        "tags"
      ],
      "quick": [
        "related_topics",
        "in_focus"
      ],
      "values": {},
      "links": {
        "related_topics": {
          "to": "topic",
          "many": true
        }
      }
    },
    "source": {
      "label": "Source",
      "description": "Something someone else made: a book, article, video, podcast, post or paper, with your highlights. Synced by the Web Clipper or Readwise, linked to what it serves. When you keep its file (a PDF in 10 Files/Documents), source_file links to it, and the highlights ICOR PDF Annotation makes in that PDF link back to this source.",
      "folder": "06 Sources",
      "template": "source.md",
      "icon": "library",
      "color": "control",
      "owner": "you",
      "required": [
        "source_type"
      ],
      "fields": [
        "author",
        "captured",
        "companies",
        "consumed",
        "created",
        "key_elements",
        "my_thought",
        "people",
        "projects",
        "published",
        "source_file",
        "source_type",
        "source_url",
        "tags",
        "topics"
      ],
      "quick": [
        "source_type",
        "author",
        "topics"
      ],
      "values": {
        "source_type": [
          "book",
          "article",
          "video",
          "podcast",
          "post",
          "paper",
          "other"
        ]
      },
      "links": {
        "projects": {
          "to": "project",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        },
        "topics": {
          "to": "topic",
          "many": true
        },
        "people": {
          "to": "person",
          "many": true
        },
        "companies": {
          "to": "company",
          "many": true
        }
      }
    },
    "meeting": {
      "label": "Meeting",
      "description": "A meeting: who was there, what was said, decided and left open.",
      "folder": "04 Notes/Meetings",
      "template": "meeting.md",
      "icon": "calendar-clock",
      "color": "control",
      "owner": "you",
      "required": [],
      "fields": [
        "created",
        "tags",
        "date",
        "started",
        "ended",
        "platform",
        "people",
        "companies",
        "projects",
        "key_elements",
        "topics"
      ],
      "quick": [
        "people",
        "projects"
      ],
      "values": {},
      "links": {
        "people": {
          "to": "person",
          "many": true
        },
        "companies": {
          "to": "company",
          "many": true
        },
        "projects": {
          "to": "project",
          "many": true
        },
        "key_elements": {
          "to": "key-element",
          "many": true
        },
        "topics": {
          "to": "topic",
          "many": true
        }
      },
      "ask": [
        "date",
        "platform"
      ]
    },
    "log": {
      "label": "AI log",
      "description": "What an AI did in this folder on one day: one entry per change, when, who, where and what. Written by the AI, never edited afterwards.",
      "folder": "09 AI/Log",
      "template": null,
      "icon": "scroll-text",
      "color": "refine",
      "owner": "ai",
      "required": [
        "date"
      ],
      "fields": [
        "created",
        "date"
      ],
      "values": {},
      "links": {},
      "path": "YYYY/MM/YYYY-MM-DD AI log.md"
    },
    "review": {
      "label": "Review",
      "description": "One review, written with the AI. Weekly (skill weekly-review, YYYY/YYYY-Www.md): what happened, what worked, what to refine, and the Weekly Goals for the coming week. Quarterly (skill quarterly-review, YYYY/YYYY-Qn.md, with `quarter` and the `week` it was held in): the goals, the three Topics in focus, and what was retired or promoted.",
      "folder": "09 AI/Reviews",
      "template": null,
      "icon": "refresh-cw",
      "color": "refine",
      "owner": "ai",
      "required": [
        "week"
      ],
      "fields": [
        "created",
        "quarter",
        "week"
      ],
      "values": {},
      "links": {},
      "path": "YYYY/YYYY-Www.md"
    },
    "bot": {
      "label": "Bot",
      "description": "One of your bots: who it is, its face, its voice and its model, with its role in plain words as the body. Its memory is the note beside it; its conversations link to it. Made by the lead bot or ICOR Agents.",
      "folder": "09 AI/Bots",
      "template": null,
      "icon": "bot",
      "color": "refine",
      "owner": "ai",
      "required": [
        "name"
      ],
      "fields": [
        "created",
        "name",
        "description",
        "face",
        "eyes",
        "color",
        "avatar",
        "section",
        "pinned",
        "order",
        "lead",
        "hidden",
        "model",
        "codex_model",
        "gemini_model",
        "tools",
        "skills",
        "voice",
        "voice_id",
        "voice_speed",
        "voice_language",
        "permission",
        "notify"
      ],
      "values": {
        "permission": [
          "ask",
          "edits",
          "plan",
          "full"
        ],
        "notify": [
          "always",
          "need",
          "never"
        ]
      },
      "links": {},
      "path": "<Name>/<Name>.md"
    },
    "conversation": {
      "label": "Conversation",
      "description": "One conversation with the AI: a bot's day (one note a day, linked to the bot) or a saved chat. The bot, the notes it was asked about and the notes it worked on are links. Written by ICOR Agents as the conversation goes.",
      "folder": "09 AI/Conversations",
      "template": null,
      "icon": "messages-square",
      "color": "refine",
      "owner": "ai",
      "required": [
        "date"
      ],
      "fields": [
        "created",
        "date",
        "bot",
        "provider",
        "source",
        "session_ids"
      ],
      "values": {},
      "links": {
        "bot": {
          "to": "bot",
          "many": false
        }
      },
      "path": "YYYY/MM/YYYY-MM-DD <name>.md"
    },
    "bot-journal": {
      "label": "Bot journal",
      "description": "One bot's journal for one day: the insights it wrote down from its own area of work after a conversation went quiet, each linked to the conversation it came from. Written by ICOR Agents; the person's own journal is never written by a bot.",
      "folder": "09 AI/Bots",
      "template": null,
      "icon": "notebook-pen",
      "color": "refine",
      "owner": "ai",
      "required": [
        "date",
        "bot"
      ],
      "fields": [
        "created",
        "date",
        "bot"
      ],
      "values": {},
      "links": {
        "bot": {
          "to": "bot",
          "many": false
        }
      },
      "path": "<Name>/Journal/YYYY-MM-DD <Name> journal.md"
    },
    "ai-routine": {
      "label": "AI routine",
      "description": "A job your AI does again and again, scheduled in ICOR Agents: which bot does it, when, and whether it is on. The steps are the body of the note, in plain words. A routine note without these properties only describes the job and never runs on its own. Not the Planner's routine (planner-routine), which is a block of steps for your day.",
      "folder": "09 AI/Routines",
      "template": null,
      "icon": "calendar-clock",
      "color": "refine",
      "owner": "ai",
      "required": [
        "bot",
        "schedule",
        "enabled"
      ],
      "fields": [
        "created",
        "bot",
        "schedule",
        "enabled",
        "permission"
      ],
      "values": {
        "enabled": [
          "true",
          "false"
        ],
        "permission": [
          "ask",
          "accept-edits"
        ]
      },
      "links": {
        "bot": {
          "to": "bot",
          "many": false
        }
      }
    }
  }
};
