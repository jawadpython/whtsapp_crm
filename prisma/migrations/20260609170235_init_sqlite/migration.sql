-- CreateTable
CREATE TABLE "users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'ADMIN',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME
);

-- CreateTable
CREATE TABLE "leads" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "phone" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "company" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "source" TEXT NOT NULL DEFAULT 'whatsapp',
    "assigned_to_id" INTEGER,
    "last_message_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "leads_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "messages" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "lead_id" INTEGER NOT NULL,
    "whatsapp_message_id" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "body" TEXT,
    "media_type" TEXT,
    "media_url" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "message_timestamp" DATETIME NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "messages_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "lead_notes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "lead_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "lead_notes_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "lead_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "activities" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "lead_id" INTEGER,
    "user_id" INTEGER,
    "type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "activities_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "whatsapp_sessions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "session_key" TEXT NOT NULL,
    "phone_number" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DISCONNECTED',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_connected_at" DATETIME,
    "last_qr_at" DATETIME,
    "reconnect_count" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_deleted_at_idx" ON "users"("deleted_at");

-- CreateIndex
CREATE INDEX "users_is_active_deleted_at_idx" ON "users"("is_active", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "leads_phone_key" ON "leads"("phone");

-- CreateIndex
CREATE INDEX "leads_status_deleted_at_idx" ON "leads"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "leads_created_at_deleted_at_idx" ON "leads"("created_at", "deleted_at");

-- CreateIndex
CREATE INDEX "leads_last_message_at_deleted_at_idx" ON "leads"("last_message_at", "deleted_at");

-- CreateIndex
CREATE INDEX "leads_assigned_to_id_deleted_at_idx" ON "leads"("assigned_to_id", "deleted_at");

-- CreateIndex
CREATE INDEX "leads_name_idx" ON "leads"("name");

-- CreateIndex
CREATE INDEX "leads_company_idx" ON "leads"("company");

-- CreateIndex
CREATE UNIQUE INDEX "messages_whatsapp_message_id_key" ON "messages"("whatsapp_message_id");

-- CreateIndex
CREATE INDEX "messages_lead_id_message_timestamp_deleted_at_idx" ON "messages"("lead_id", "message_timestamp", "deleted_at");

-- CreateIndex
CREATE INDEX "messages_direction_deleted_at_idx" ON "messages"("direction", "deleted_at");

-- CreateIndex
CREATE INDEX "messages_created_at_deleted_at_idx" ON "messages"("created_at", "deleted_at");

-- CreateIndex
CREATE INDEX "lead_notes_lead_id_deleted_at_idx" ON "lead_notes"("lead_id", "deleted_at");

-- CreateIndex
CREATE INDEX "lead_notes_user_id_deleted_at_idx" ON "lead_notes"("user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "lead_notes_created_at_deleted_at_idx" ON "lead_notes"("created_at", "deleted_at");

-- CreateIndex
CREATE INDEX "activities_created_at_deleted_at_idx" ON "activities"("created_at", "deleted_at");

-- CreateIndex
CREATE INDEX "activities_lead_id_deleted_at_idx" ON "activities"("lead_id", "deleted_at");

-- CreateIndex
CREATE INDEX "activities_user_id_deleted_at_idx" ON "activities"("user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "activities_type_deleted_at_idx" ON "activities"("type", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_sessions_session_key_key" ON "whatsapp_sessions"("session_key");

-- CreateIndex
CREATE INDEX "whatsapp_sessions_status_deleted_at_idx" ON "whatsapp_sessions"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "whatsapp_sessions_is_active_deleted_at_idx" ON "whatsapp_sessions"("is_active", "deleted_at");

-- CreateIndex
CREATE INDEX "whatsapp_sessions_last_connected_at_deleted_at_idx" ON "whatsapp_sessions"("last_connected_at", "deleted_at");
