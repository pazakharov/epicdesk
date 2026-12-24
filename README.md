# Система постановки задач человеку и программному агенту

Веб-приложение с канбан-досками, разграничением прав по проектам, REST API и сетевым MCP-сервером для программных агентов.

- `backend/` - NestJS 12 (Express, ESM), PostgreSQL 18, Drizzle ORM, Swagger, MCP TypeScript SDK v2, Vitest.
- `frontend/` - Vite 8, React 19, React Router 8, Redux Toolkit 2 + RTK Query, `@dnd-kit`, `react-hook-form` + `zod`. Без UI-библиотек: собственные стили и вёрстка.
- `backend/drizzle/` - SQL-миграции; `backend/src/db/schema.ts` - Drizzle-схема БД (20 таблиц).

## Требования

- Node.js 22.23.4 (зафиксировано в `.nvmrc` и `engines` каждого проекта) и pnpm 12.
- Docker с Compose - для PostgreSQL 18. Локально установленный PostgreSQL не требуется.

В обоих проектах в `pnpm-workspace.yaml` задан `nodeLinker: hoisted`: зависимости раскладываются в `node_modules` без junction-точек. Это устраняет ошибки Windows вида `os error 448` («untrusted mount point») и `Cannot find module ...\node_modules\vite\bin\vite.js`, которые возможны с обычной изолированной раскладкой pnpm в ограниченных терминалах. Файлы `pnpm-workspace.yaml` здесь хранят только настройки pnpm 12 (`allowBuilds`, `minimumReleaseAgeExclude`, `nodeLinker`) и не объединяют `backend/` и `frontend/` в общий workspace.

## Быстрый старт

### 1. PostgreSQL

```powershell
docker compose up -d db
docker compose ps
```

По умолчанию контейнер доступен на `127.0.0.1:5432` (БД/пользователь/пароль `vkr`/`vkr`/`vkr`). Данные хранятся в named volume `pgdata`: `docker compose down` их сохраняет, `docker compose down -v` полностью сбрасывает локальную БД.

Если порт 5432 уже занят, создайте в корне `.env` (по примеру `.env.example`) с другим портом, например `POSTGRES_PORT=55432`, и укажите тот же порт в `DATABASE_URL` в `backend/.env`.

### 2. Backend

```powershell
cd backend
Copy-Item .env.example .env
pnpm install
pnpm db:migrate
pnpm start:dev
```

В `backend/.env` при необходимости поправьте `DATABASE_URL`, `JWT_ACCESS_SECRET` (не короче 16 символов) и остальные переменные. Миграции лежат в `backend/drizzle/` и **не применяются автоматически** при старте - используйте `pnpm db:migrate`.

Backend слушает `http://localhost:3000`:

- REST API - `http://localhost:3000/api/v1`
- Swagger UI - `http://localhost:3000/api/docs` (в dev включён `SWAGGER_ENABLED=true`)
- OpenAPI JSON - `http://localhost:3000/api/openapi.json`; ссылка на него есть в описании Swagger UI
- MCP (Streamable HTTP, stateless) - `http://localhost:3000/mcp`

В Swagger UI доступны две схемы авторизации: `userJwt` (access JWT пользователя) и `agentToken` (токен агента `agt_...`).

### 3. Frontend

```powershell
cd frontend
Copy-Item .env.example .env
pnpm install
pnpm dev
```

Frontend откроется на `http://localhost:5173`. Vite проксирует `/api` на `http://localhost:3000`, поэтому cookie и запросы same-origin.

Сгенерированный RTK Query клиент уже лежит в `frontend/src/api/generated/api.ts` (и снимок OpenAPI - в `frontend/openapi.json`). После изменения backend-контракта при запущенном backend выполните:

```powershell
pnpm generate-api
```

Скрипт скачивает спецификацию по `OPENAPI_URL` из `frontend/.env` (по умолчанию `http://localhost:3000/api/openapi.json`), запускает `@rtk-query/codegen-openapi` и обновляет `src/api/generated`. Сгенерированные файлы не редактируются руками.

## Переменные окружения

### `backend/.env`

| Переменная | Назначение | Пример |
| --- | --- | --- |
| `PORT` | HTTP-порт backend | `3000` |
| `DATABASE_URL` | Строка подключения PostgreSQL | `postgres://vkr:vkr@localhost:5432/vkr` |
| `JWT_ACCESS_SECRET` | Секрет HS256 для access JWT | случайная строка ≥ 16 символов |
| `ACCESS_TOKEN_TTL` | Время жизни access JWT | `15m` |
| `REFRESH_SESSION_TTL` | Абсолютный срок сессии входа | `24h` |
| `APP_PUBLIC_URL` | Базовый URL фронтенда для ссылок в письмах и проверки Origin | `http://localhost:5173` |
| `MAIL_TRANSPORT` | Транспорт писем: `log` (только лог) или `smtp` (реальная отправка) | `log` |
| `SMTP_HOST` | SMTP-хост (обязателен при `MAIL_TRANSPORT=smtp`) | `connect.smtp.bz` |
| `SMTP_PORT` | SMTP-порт | `2525` |
| `SMTP_SECURE` | `true` — неявный TLS (обычно порт 465); `false` — STARTTLS на 587/2525; по умолчанию `true` только для 465 | `false` |
| `SMTP_USER` | Логин SMTP (обязателен при `MAIL_TRANSPORT=smtp`) | `user@example.com` |
| `SMTP_PASSWORD` | Пароль SMTP (обязателен при `MAIL_TRANSPORT=smtp`) | секрет |
| `SMTP_FROM` | Адрес отправителя в письмах | `noreply@epicdesk.ru` |
| `SWAGGER_ENABLED` | Включает Swagger UI и `/api/openapi.json` | `true` |
| `COOKIE_SECURE` | Флаг `Secure` для refresh-cookie (для prod за HTTPS) | `false` |

### `frontend/.env`

| Переменная | Назначение | Пример |
| --- | --- | --- |
| `OPENAPI_URL` | Откуда `pnpm generate-api` скачивает OpenAPI | `http://localhost:3000/api/openapi.json` |

## Почта

`MailPort` имеет две реализации, выбор — переменной `MAIL_TRANSPORT`:

- `log` (по умолчанию) — `LogMailAdapter`: письма не покидают сервер, а пишутся в лог NestJS с меткой `[MAIL:log]` в виде JSON:

  ```text
  [Mail] [MAIL:log] {"kind":"email-verification","to":"user@example.com","subject":"...","text":"... http://localhost:5173/verify-email?token=... ..."}
  ```

- `smtp` — `SmtpMailAdapter` поверх официального модуля `@nestjs/mail` (`Mailer` + `SmtpTransport`): реальная отправка через SMTP. Обязательны `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` (валидация env падает при старте, если их нет), остальные параметры — `SMTP_PORT` (по умолчанию 2525), `SMTP_SECURE` (авто: `true` для 465, иначе STARTTLS с `startTls: 'required'`), `SMTP_FROM` (по умолчанию `noreply@epicdesk.ru`). Пул SMTP-соединений, таймауты 10s/10s/30s/1m, без повторов (`retry: false`). Пример для smtp.bz: `MAIL_TRANSPORT=smtp`, `SMTP_HOST=connect.smtp.bz`, `SMTP_PORT=2525`, `SMTP_USER`/`SMTP_PASSWORD` — из раздела SMTP личного кабинета smtp.bz, `SMTP_FROM` — адрес на подтверждённом домене `epicdesk.ru`. Успешная отправка логируется как `[MAIL:smtp] ... sent ... (messageId=...)`, ошибка — `[MAIL:smtp] failed to send ...` с пробросом исключения.

Сценарии писем:
- Подтверждение почты: ссылка `${APP_PUBLIC_URL}/verify-email?token=...`, срок 24 часа, токен одноразовый; без подтверждения вход возвращает 403 `EMAIL_NOT_VERIFIED`.
- Сброс пароля: ссылка `${APP_PUBLIC_URL}/reset-password?token=...`, срок 1 час, токен одноразовый; ответ на запрос всегда 202 и не раскрывает существование почты. После сброса пароля отзываются все сессии входа, токены агентов остаются.
- Приглашения в проекты остаются внутри интерфейса (раздел «Проекты» у приглашённого).

В режиме `log` письмо никуда не отправляется. Чтобы пройти регистрацию или сброс пароля вручную, скопируйте ссылку из строки лога backend. В режиме `smtp` письма реально уходят через SMTP-сервер; для локальной разработки без реальной отправки оставляйте `MAIL_TRANSPORT=log`.

## Агенты: REST и MCP

Пользователь создаёт агента и выпускает токен в разделе «Агенты и токены». Значение токена (`agt_...`) показывается **один раз** сразу после выпуска; в БД хранится только SHA-256-хеш. Токен действует до отзыва. Дополнительное разрешение задаётся при выпуске и не изменяется.

Один и тот же токен работает и в MCP, и в REST с одинаковыми правами (общий `AccessPolicy`):

- по умолчанию: читать доступные проекты, доски, задачи и карточки (включая задачи вне досок), брать свободную задачу, менять статус на любой кроме «Выполнена», добавлять комментарий и изменять/удалять только свой комментарий;
- с дополнительным разрешением: создавать и изменять эпики, истории, задачи, зависимости и назначать исполнителя (участника проекта или агента с действующим токеном на проект);
- всегда запрещено агенту: удалять эпики/истории/задачи/зависимости, управлять досками, спринтами, участниками, проектами, статусами и переводить задачу в «Выполнена»; UI-only операции через REST возвращают 403.

Взятие задачи атомарно: при одновременном взятии одной свободной задачи двумя агентами успех получает только один, второй получает 409 `TASK_ALREADY_TAKEN`. Статус «В работе» ищется по текущему названию без учёта регистра; если такого статуса в проекте нет, агент обязан передать явный `status_id` (не «Новая» и не «Выполнена»).

Пример конфигурации MCP-клиента (поля могут называться по-разному в зависимости от клиента; нужен Streamable HTTP и заголовок Authorization):

```json
{
  "mcpServers": {
    "task-board": {
      "type": "http",
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer agt_..."
      }
    }
  }
}
```

Транспорт MCP - Streamable HTTP без серверных сессий: на каждый запрос создаётся экземпляр сервера, привязанный к агенту из Bearer-токена. Без токена, с отозванным токеном и с JWT пользователя MCP отвечает 401/403. При подключении сервер передаёт агенту инструкции по системе и правилам работы в поле `instructions` ответа на `initialize`, а инструмент `get_agent_guide` возвращает полную справку с учётом прав текущего токена. Инструменты MCP:

- по умолчанию: `get_agent_guide`, `list_projects`, `list_boards`, `list_tasks`, `get_task`, `take_task`, `set_task_status`, `add_comment`, `update_comment`, `delete_comment`;
- с дополнительным разрешением: `create_epic`, `update_epic`, `create_story`, `update_story`, `create_task`, `update_task`, `add_story_dependency`, `add_task_dependency`, `set_task_assignee`.

Доменные ошибки MCP возвращаются как ошибки инструментов с JSON `{ "code", "message", "status" }`.

Пример REST-запроса с токеном агента:

```powershell
Invoke-RestMethod -Uri http://localhost:3000/api/v1/projects -Headers @{ Authorization = "Bearer agt_..." }
```

## Аутентификация и сессии

- Почта - логин; при регистрации и входе обрезается и приводится к нижнему регистру. Отображаемое имя пользователя в интерфейсе - локальная часть почты; приглашение выполняется по почте.
- Пароли хранятся только как Argon2id-хеш.
- Access JWT (HS256, 15 минут) хранится только в памяти Redux и передаётся в `Authorization: Bearer`. В `localStorage`/`sessionStorage` он не пишется.
- Refresh-токен - непрозрачная строка в HttpOnly cookie `refresh_token` c `SameSite=Lax`, `Path=/api/v1/auth`; в БД хранится SHA-256-хеш. Ротация refresh не продлевает абсолютный срок сессии 24 часа от входа. Повторное использование уже ротированного refresh-токена отзывает всю сессию (family).
- При загрузке SPA вызывается refresh для восстановления сессии; запросы с 401 один раз повторяются после single-flight refresh в `src/api/baseQuery.ts`.
- Для изменяющих запросов с заголовком `Origin` проверяется доверенный источник (`APP_PUBLIC_URL` или собственный origin backend).
- Сессия ограничена 24 часами; после выхода, сброса пароля или истечения срока нужен повторный вход.

## Команды

### Backend (`backend/`)

| Команда | Действие |
| --- | --- |
| `pnpm start:dev` | NestJS в watch-режиме |
| `pnpm build` | Сборка в `dist/` |
| `pnpm start` | Запуск собранного приложения |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Проверка TypeScript strict |
| `pnpm test` | Модульные тесты Vitest (`test/**/*.spec.ts`) |
| `pnpm db:generate` | Генерация SQL-миграции через `drizzle-kit generate` |
| `pnpm db:migrate` | Ручное применение миграций |
| `pnpm db:studio` | Drizzle Studio (опционально) |

Тесты только модульные: матрица прав агента, `AccessPolicy` с моками репозиториев, правила зависимостей и статусов, циклы, спринты, выбор статуса и план взятия задачи, ротация refresh и обнаружение reuse, одноразовость и сроки токенов, длительности, шаблоны писем. Интеграционных/E2E-тестов и тестов фронтенда в репозитории нет; сквозные сценарии проверяются вручную.

### Frontend (`frontend/`)

| Команда | Действие |
| --- | --- |
| `pnpm dev` | Vite на `http://localhost:5173` с proxy `/api` → `http://localhost:3000` |
| `pnpm build` | `tsc --noEmit && vite build` |
| `pnpm preview` | Предпросмотр production-сборки |
| `pnpm lint` | ESLint (сгенерированный клиент исключён) |
| `pnpm typecheck` | Проверка TypeScript strict |
| `pnpm generate-api` | Загрузка OpenAPI и генерация RTK Query клиента (нужен запущенный backend) |

## База данных и миграции

- 20 таблиц; Drizzle-схема - `backend/src/db/schema.ts`.
- Первичные ключи - UUIDv7 через встроенную функцию PostgreSQL 18 `uuidv7()`, отметки времени - `timestamptz`, даты спринтов - `date`, удаление физическое.
- Ограничения целостности: уникальность почты и названий статусов без учёта регистра, системные ключи статусов только `new`/`done`, частичный уникальный индекс одного активного спринта на проект, уникальные рёбра зависимостей и запрет самозависимостей, один исполнитель задачи, согласованность фильтра доски, проверка дат спринта.
- Конкурентные операции (взятие задачи, активация спринта, изменение статусов и зависимостей, удаление проекта/статуса/спринта) выполняются в транзакциях с блокировками строк проекта, задачи, статуса или спринта.
- При удалении проекта каскадно удаляются его эпики, истории, задачи, спринты, доски, статусы, комментарии, приглашения, участники и привязки токенов к проекту. При удалении пустого эпика или пустого запланированного спринта фильтры ссылающихся досок переводятся в «все задачи проекта».

## Структура backend

```text
backend/src/
  main.ts, app.module.ts       bootstrap, Swagger, глобальные guard'ы/фильтры
  config/env.ts                zod-валидация окружения
  common/                      Problem Details, валидация, OriginGuard, модели ответов
  db/                          Drizzle-схема и DatabaseModule
  mail/                        MailPort, LogMailAdapter, шаблоны писем
  access/                      ActorService, AccessPolicy, матрица прав, AuthGuard
  auth/                        регистрация, подтверждение почты, вход, refresh, сброс пароля
  projects/                    проекты, участники, приглашения, владение
  work-items/                  эпики, истории, задачи, зависимости, дерево проекта
  boards/                      статусы и доски
  sprints/                     спринты и состав историй
  comments/                    комментарии
  agents/                      справочник агентов и токены
  mcp/                         stateless MCP-сервер и инструменты
```

## Структура frontend

```text
frontend/src/
  api/                         baseQuery с single-flight refresh, session, emptyApi, generated/api.ts
  components/                  AppShell, AuthGate, ProjectNav, Modal, ConfirmDialog
  lib/                         форматирование, Problem Details → формы, toast, заголовки
  pages/                       auth/*, ProjectsPage, ProjectPage, BoardsPage, BoardPage,
                               TaskPage, SprintsPage, MembersPage, AgentsPage, TokenIssuedPage
  store/                       Redux Toolkit: auth (только память), issuedToken (только память), RTK Query
  styles/                      proto.css, font.css, app.css (дополнения в том же стиле)
```

## Деплой (GitHub Actions)

В репозитории есть два ручных workflow: `.github/workflows/deploy-backend.yml` и `.github/workflows/deploy-frontend.yml`. Оба запускаются через `workflow_dispatch` с выбором GitHub Environment (например, `production`), копируют проект через `rsync` в `/home/deploy/app/` на сервере и пересобирают нужный контейнер через `docker compose`.

В GitHub Environment `production` нужно добавить:

**Secrets**

| Secret | Значение |
| --- | --- |
| `HOST` | IP сервера |
| `USER` | `deploy` |
| `ID_RSA` | приватный RSA-ключ deploy-пользователя |
| `KNOWN_HOSTS` | строка `ssh-keyscan` для `HOST` |
| `JWT_ACCESS_SECRET` | случайная строка не короче 16 символов |
| `POSTGRES_PASSWORD` | пароль PostgreSQL (лучше 32+ буквенно-цифровых символа) |
| `SMTP_PASSWORD` | пароль SMTP (при `MAIL_TRANSPORT=smtp`) |

**Variables**

| Variable | Пример |
| --- | --- |
| `POSTGRES_DB` | `vkr` |
| `POSTGRES_USER` | `vkr` |
| `APP_PUBLIC_URL` | `https://epicdesk.ru` |
| `ACCESS_TOKEN_TTL` | `15m` |
| `REFRESH_SESSION_TTL` | `24h` |
| `MAIL_TRANSPORT` | `log` или `smtp` |
| `SMTP_HOST` | `connect.smtp.bz` |
| `SMTP_PORT` | `2525` |
| `SMTP_SECURE` | `false` |
| `SMTP_USER` | логин SMTP из smtp.bz |
| `SMTP_FROM` | `noreply@epicdesk.ru` |
| `SWAGGER_ENABLED` | `true` |
| `COOKIE_SECURE` | `true` |

Workflow backend собирает образ, применяет миграции (`pnpm db:migrate`) и пересоздаёт контейнер `backend`. Workflow frontend пересобирает только `frontend`. На сервере nginx принимает `epicdesk.ru` (frontend + прокси `/api/` и `/mcp` на backend) и `api.epicdesk.ru` (backend), HTTPS-сертификаты обслуживает certbot.

## Проверка

```powershell
# backend
cd backend
pnpm typecheck; pnpm test; pnpm lint; pnpm build

# frontend
cd frontend
pnpm typecheck; pnpm lint; pnpm build
```

После запуска backend и frontend откройте `http://localhost:5173`, зарегистрируйтесь, возьмите ссылку подтверждения из лога backend, войдите и проверьте основные сценарии: проекты, приглашения, дерево эпиков/историй/задач, доски и drag-and-drop, зависимости, спринты, участники, агенты и токены, а также MCP/REST с токеном `agt_...`.
