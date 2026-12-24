import { emptyApi as api } from "../emptyApi";
export const addTagTypes = [
  "auth",
  "projects",
  "invitations",
  "work-items",
  "statuses",
  "boards",
  "sprints",
  "comments",
  "agents",
  "agent-tokens",
] as const;
const injectedRtkApi = api
  .enhanceEndpoints({
    addTagTypes,
  })
  .injectEndpoints({
    endpoints: (build) => ({
      register: build.mutation<RegisterApiResponse, RegisterApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/auth/register`,
          method: "POST",
          body: queryArg.registerDto,
        }),
        invalidatesTags: ["auth"],
      }),
      verifyEmail: build.mutation<VerifyEmailApiResponse, VerifyEmailApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/auth/verify-email`,
          method: "POST",
          body: queryArg.verifyEmailDto,
        }),
        invalidatesTags: ["auth"],
      }),
      resendVerification: build.mutation<
        ResendVerificationApiResponse,
        ResendVerificationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/auth/resend-verification`,
          method: "POST",
          body: queryArg.emailRequestDto,
        }),
        invalidatesTags: ["auth"],
      }),
      login: build.mutation<LoginApiResponse, LoginApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/auth/login`,
          method: "POST",
          body: queryArg.loginDto,
        }),
        invalidatesTags: ["auth"],
      }),
      refresh: build.mutation<RefreshApiResponse, RefreshApiArg>({
        query: () => ({ url: `/api/v1/auth/refresh`, method: "POST" }),
        invalidatesTags: ["auth"],
      }),
      logout: build.mutation<LogoutApiResponse, LogoutApiArg>({
        query: () => ({ url: `/api/v1/auth/logout`, method: "POST" }),
        invalidatesTags: ["auth"],
      }),
      requestPasswordReset: build.mutation<
        RequestPasswordResetApiResponse,
        RequestPasswordResetApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/auth/password-reset/request`,
          method: "POST",
          body: queryArg.emailRequestDto,
        }),
        invalidatesTags: ["auth"],
      }),
      confirmPasswordReset: build.mutation<
        ConfirmPasswordResetApiResponse,
        ConfirmPasswordResetApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/auth/password-reset/confirm`,
          method: "POST",
          body: queryArg.passwordResetConfirmDto,
        }),
        invalidatesTags: ["auth"],
      }),
      listProjects: build.query<ListProjectsApiResponse, ListProjectsApiArg>({
        query: () => ({ url: `/api/v1/projects` }),
        providesTags: ["projects"],
      }),
      createProject: build.mutation<
        CreateProjectApiResponse,
        CreateProjectApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects`,
          method: "POST",
          body: queryArg.createProjectDto,
        }),
        invalidatesTags: ["projects"],
      }),
      getProject: build.query<GetProjectApiResponse, GetProjectApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}`,
        }),
        providesTags: ["projects"],
      }),
      updateProject: build.mutation<
        UpdateProjectApiResponse,
        UpdateProjectApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}`,
          method: "PATCH",
          body: queryArg.updateProjectDto,
        }),
        invalidatesTags: ["projects"],
      }),
      deleteProject: build.mutation<
        DeleteProjectApiResponse,
        DeleteProjectApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["projects"],
      }),
      closeProject: build.mutation<CloseProjectApiResponse, CloseProjectApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/projects/${queryArg.projectId}/close`,
            method: "POST",
          }),
          invalidatesTags: ["projects"],
        },
      ),
      reopenProject: build.mutation<
        ReopenProjectApiResponse,
        ReopenProjectApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/reopen`,
          method: "POST",
        }),
        invalidatesTags: ["projects"],
      }),
      listProjectMembers: build.query<
        ListProjectMembersApiResponse,
        ListProjectMembersApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/members`,
        }),
        providesTags: ["projects"],
      }),
      inviteMember: build.mutation<InviteMemberApiResponse, InviteMemberApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/projects/${queryArg.projectId}/invitations`,
            method: "POST",
            body: queryArg.inviteMemberDto,
          }),
          invalidatesTags: ["projects"],
        },
      ),
      removeMember: build.mutation<RemoveMemberApiResponse, RemoveMemberApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/projects/${queryArg.projectId}/members/${queryArg.userId}`,
            method: "DELETE",
          }),
          invalidatesTags: ["projects"],
        },
      ),
      leaveProject: build.mutation<LeaveProjectApiResponse, LeaveProjectApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/projects/${queryArg.projectId}/leave`,
            method: "POST",
          }),
          invalidatesTags: ["projects"],
        },
      ),
      transferOwnership: build.mutation<
        TransferOwnershipApiResponse,
        TransferOwnershipApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/transfer-ownership`,
          method: "POST",
          body: queryArg.transferOwnershipDto,
        }),
        invalidatesTags: ["projects"],
      }),
      listAssignableAgents: build.query<
        ListAssignableAgentsApiResponse,
        ListAssignableAgentsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/assignable-agents`,
        }),
        providesTags: ["projects"],
      }),
      listIncomingInvitations: build.query<
        ListIncomingInvitationsApiResponse,
        ListIncomingInvitationsApiArg
      >({
        query: () => ({ url: `/api/v1/invitations/incoming` }),
        providesTags: ["invitations"],
      }),
      acceptInvitation: build.mutation<
        AcceptInvitationApiResponse,
        AcceptInvitationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/invitations/${queryArg.invitationId}/accept`,
          method: "POST",
        }),
        invalidatesTags: ["invitations"],
      }),
      declineInvitation: build.mutation<
        DeclineInvitationApiResponse,
        DeclineInvitationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/invitations/${queryArg.invitationId}/decline`,
          method: "POST",
        }),
        invalidatesTags: ["invitations"],
      }),
      getProjectTree: build.query<
        GetProjectTreeApiResponse,
        GetProjectTreeApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/tree`,
        }),
        providesTags: ["work-items"],
      }),
      createEpic: build.mutation<CreateEpicApiResponse, CreateEpicApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/epics`,
          method: "POST",
          body: queryArg.createEpicDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      updateEpic: build.mutation<UpdateEpicApiResponse, UpdateEpicApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/epics/${queryArg.epicId}`,
          method: "PATCH",
          body: queryArg.updateEpicDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      deleteEpic: build.mutation<DeleteEpicApiResponse, DeleteEpicApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/epics/${queryArg.epicId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["work-items"],
      }),
      createStory: build.mutation<CreateStoryApiResponse, CreateStoryApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/epics/${queryArg.epicId}/stories`,
          method: "POST",
          body: queryArg.createStoryDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      updateStory: build.mutation<UpdateStoryApiResponse, UpdateStoryApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/stories/${queryArg.storyId}`,
          method: "PATCH",
          body: queryArg.updateStoryDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      deleteStory: build.mutation<DeleteStoryApiResponse, DeleteStoryApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/stories/${queryArg.storyId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["work-items"],
      }),
      addStoryDependency: build.mutation<
        AddStoryDependencyApiResponse,
        AddStoryDependencyApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/stories/${queryArg.storyId}/dependencies`,
          method: "POST",
          body: queryArg.createStoryDependencyDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      removeStoryDependency: build.mutation<
        RemoveStoryDependencyApiResponse,
        RemoveStoryDependencyApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/stories/${queryArg.storyId}/dependencies/${queryArg.predecessorStoryId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["work-items"],
      }),
      createTask: build.mutation<CreateTaskApiResponse, CreateTaskApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/stories/${queryArg.storyId}/tasks`,
          method: "POST",
          body: queryArg.createTaskDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      getTask: build.query<GetTaskApiResponse, GetTaskApiArg>({
        query: (queryArg) => ({ url: `/api/v1/tasks/${queryArg.taskId}` }),
        providesTags: ["work-items"],
      }),
      updateTask: build.mutation<UpdateTaskApiResponse, UpdateTaskApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/tasks/${queryArg.taskId}`,
          method: "PATCH",
          body: queryArg.updateTaskDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      deleteTask: build.mutation<DeleteTaskApiResponse, DeleteTaskApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/tasks/${queryArg.taskId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["work-items"],
      }),
      setTaskAssignee: build.mutation<
        SetTaskAssigneeApiResponse,
        SetTaskAssigneeApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/tasks/${queryArg.taskId}/assignee`,
          method: "PUT",
          body: queryArg.setTaskAssigneeDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      takeTask: build.mutation<TakeTaskApiResponse, TakeTaskApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/tasks/${queryArg.taskId}/take`,
          method: "POST",
          body: queryArg.takeTaskDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      addTaskDependency: build.mutation<
        AddTaskDependencyApiResponse,
        AddTaskDependencyApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/tasks/${queryArg.taskId}/dependencies`,
          method: "POST",
          body: queryArg.createTaskDependencyDto,
        }),
        invalidatesTags: ["work-items"],
      }),
      removeTaskDependency: build.mutation<
        RemoveTaskDependencyApiResponse,
        RemoveTaskDependencyApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/tasks/${queryArg.taskId}/dependencies/${queryArg.predecessorTaskId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["work-items"],
      }),
      listStatuses: build.query<ListStatusesApiResponse, ListStatusesApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/statuses`,
        }),
        providesTags: ["statuses"],
      }),
      createStatus: build.mutation<CreateStatusApiResponse, CreateStatusApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/projects/${queryArg.projectId}/statuses`,
            method: "POST",
            body: queryArg.statusNameDto,
          }),
          invalidatesTags: ["statuses"],
        },
      ),
      reorderStatuses: build.mutation<
        ReorderStatusesApiResponse,
        ReorderStatusesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/statuses/order`,
          method: "PUT",
          body: queryArg.reorderStatusesDto,
        }),
        invalidatesTags: ["statuses"],
      }),
      renameStatus: build.mutation<RenameStatusApiResponse, RenameStatusApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/statuses/${queryArg.statusId}`,
            method: "PATCH",
            body: queryArg.statusNameDto,
          }),
          invalidatesTags: ["statuses"],
        },
      ),
      deleteStatus: build.mutation<DeleteStatusApiResponse, DeleteStatusApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/statuses/${queryArg.statusId}`,
            method: "DELETE",
          }),
          invalidatesTags: ["statuses"],
        },
      ),
      listBoards: build.query<ListBoardsApiResponse, ListBoardsApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/boards`,
        }),
        providesTags: ["boards"],
      }),
      createBoard: build.mutation<CreateBoardApiResponse, CreateBoardApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/boards`,
          method: "POST",
          body: queryArg.createBoardDto,
        }),
        invalidatesTags: ["boards"],
      }),
      getBoard: build.query<GetBoardApiResponse, GetBoardApiArg>({
        query: (queryArg) => ({ url: `/api/v1/boards/${queryArg.boardId}` }),
        providesTags: ["boards"],
      }),
      updateBoard: build.mutation<UpdateBoardApiResponse, UpdateBoardApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/boards/${queryArg.boardId}`,
          method: "PATCH",
          body: queryArg.updateBoardDto,
        }),
        invalidatesTags: ["boards"],
      }),
      deleteBoard: build.mutation<DeleteBoardApiResponse, DeleteBoardApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/boards/${queryArg.boardId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["boards"],
      }),
      listSprints: build.query<ListSprintsApiResponse, ListSprintsApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/projects/${queryArg.projectId}/sprints`,
        }),
        providesTags: ["sprints"],
      }),
      createSprint: build.mutation<CreateSprintApiResponse, CreateSprintApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/projects/${queryArg.projectId}/sprints`,
            method: "POST",
            body: queryArg.createSprintDto,
          }),
          invalidatesTags: ["sprints"],
        },
      ),
      updateSprint: build.mutation<UpdateSprintApiResponse, UpdateSprintApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/sprints/${queryArg.sprintId}`,
            method: "PATCH",
            body: queryArg.updateSprintDto,
          }),
          invalidatesTags: ["sprints"],
        },
      ),
      deleteSprint: build.mutation<DeleteSprintApiResponse, DeleteSprintApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/v1/sprints/${queryArg.sprintId}`,
            method: "DELETE",
          }),
          invalidatesTags: ["sprints"],
        },
      ),
      activateSprint: build.mutation<
        ActivateSprintApiResponse,
        ActivateSprintApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/sprints/${queryArg.sprintId}/activate`,
          method: "POST",
        }),
        invalidatesTags: ["sprints"],
      }),
      completeSprint: build.mutation<
        CompleteSprintApiResponse,
        CompleteSprintApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/sprints/${queryArg.sprintId}/complete`,
          method: "POST",
        }),
        invalidatesTags: ["sprints"],
      }),
      addStoryToSprint: build.mutation<
        AddStoryToSprintApiResponse,
        AddStoryToSprintApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/sprints/${queryArg.sprintId}/stories/${queryArg.storyId}`,
          method: "PUT",
        }),
        invalidatesTags: ["sprints"],
      }),
      removeStoryFromSprint: build.mutation<
        RemoveStoryFromSprintApiResponse,
        RemoveStoryFromSprintApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/sprints/${queryArg.sprintId}/stories/${queryArg.storyId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["sprints"],
      }),
      addComment: build.mutation<AddCommentApiResponse, AddCommentApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/tasks/${queryArg.taskId}/comments`,
          method: "POST",
          body: queryArg.commentBodyDto,
        }),
        invalidatesTags: ["comments"],
      }),
      updateComment: build.mutation<
        UpdateCommentApiResponse,
        UpdateCommentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/comments/${queryArg.commentId}`,
          method: "PATCH",
          body: queryArg.commentBodyDto,
        }),
        invalidatesTags: ["comments"],
      }),
      deleteComment: build.mutation<
        DeleteCommentApiResponse,
        DeleteCommentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/comments/${queryArg.commentId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["comments"],
      }),
      listAgents: build.query<ListAgentsApiResponse, ListAgentsApiArg>({
        query: () => ({ url: `/api/v1/agents` }),
        providesTags: ["agents"],
      }),
      createAgent: build.mutation<CreateAgentApiResponse, CreateAgentApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/agents`,
          method: "POST",
          body: queryArg.agentNameDto,
        }),
        invalidatesTags: ["agents"],
      }),
      renameAgent: build.mutation<RenameAgentApiResponse, RenameAgentApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/agents/${queryArg.agentId}`,
          method: "PATCH",
          body: queryArg.agentNameDto,
        }),
        invalidatesTags: ["agents"],
      }),
      deleteAgent: build.mutation<DeleteAgentApiResponse, DeleteAgentApiArg>({
        query: (queryArg) => ({
          url: `/api/v1/agents/${queryArg.agentId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["agents"],
      }),
      listAgentTokens: build.query<
        ListAgentTokensApiResponse,
        ListAgentTokensApiArg
      >({
        query: () => ({ url: `/api/v1/agent-tokens` }),
        providesTags: ["agent-tokens"],
      }),
      issueAgentToken: build.mutation<
        IssueAgentTokenApiResponse,
        IssueAgentTokenApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/agent-tokens`,
          method: "POST",
          body: queryArg.issueAgentTokenDto,
        }),
        invalidatesTags: ["agent-tokens"],
      }),
      revokeAgentToken: build.mutation<
        RevokeAgentTokenApiResponse,
        RevokeAgentTokenApiArg
      >({
        query: (queryArg) => ({
          url: `/api/v1/agent-tokens/${queryArg.tokenId}/revoke`,
          method: "POST",
        }),
        invalidatesTags: ["agent-tokens"],
      }),
    }),
    overrideExisting: false,
  });
export { injectedRtkApi as taskBoardApi };
export type RegisterApiResponse = /** статус 201 */ RegisterResponseDto;
export type RegisterApiArg = {
  registerDto: RegisterDto;
};
export type VerifyEmailApiResponse = /** статус 200 */ MessageDto;
export type VerifyEmailApiArg = {
  verifyEmailDto: VerifyEmailDto;
};
export type ResendVerificationApiResponse = /** статус 202 */ MessageDto;
export type ResendVerificationApiArg = {
  emailRequestDto: EmailRequestDto;
};
export type LoginApiResponse = /** статус 200 */ AuthResponseDto;
export type LoginApiArg = {
  loginDto: LoginDto;
};
export type RefreshApiResponse = /** статус 200 */ AuthResponseDto;
export type RefreshApiArg = void;
export type LogoutApiResponse = unknown;
export type LogoutApiArg = void;
export type RequestPasswordResetApiResponse = /** статус 202 */ MessageDto;
export type RequestPasswordResetApiArg = {
  emailRequestDto: EmailRequestDto;
};
export type ConfirmPasswordResetApiResponse = /** статус 200 */ MessageDto;
export type ConfirmPasswordResetApiArg = {
  passwordResetConfirmDto: PasswordResetConfirmDto;
};
export type ListProjectsApiResponse = /** статус 200 */ ProjectDto[];
export type ListProjectsApiArg = void;
export type CreateProjectApiResponse = /** статус 201 */ ProjectDto;
export type CreateProjectApiArg = {
  createProjectDto: CreateProjectDto;
};
export type GetProjectApiResponse = /** статус 200 */ ProjectDto;
export type GetProjectApiArg = {
  projectId: string;
};
export type UpdateProjectApiResponse = /** статус 200 */ ProjectDto;
export type UpdateProjectApiArg = {
  projectId: string;
  updateProjectDto: UpdateProjectDto;
};
export type DeleteProjectApiResponse = unknown;
export type DeleteProjectApiArg = {
  projectId: string;
};
export type CloseProjectApiResponse = /** статус 200 */ ProjectDto;
export type CloseProjectApiArg = {
  projectId: string;
};
export type ReopenProjectApiResponse = /** статус 200 */ ProjectDto;
export type ReopenProjectApiArg = {
  projectId: string;
};
export type ListProjectMembersApiResponse =
  /** статус 200 */ MembersResponseDto;
export type ListProjectMembersApiArg = {
  projectId: string;
};
export type InviteMemberApiResponse = /** статус 201 */ InvitationDto;
export type InviteMemberApiArg = {
  projectId: string;
  inviteMemberDto: InviteMemberDto;
};
export type RemoveMemberApiResponse = unknown;
export type RemoveMemberApiArg = {
  projectId: string;
  userId: string;
};
export type LeaveProjectApiResponse = unknown;
export type LeaveProjectApiArg = {
  projectId: string;
};
export type TransferOwnershipApiResponse = /** статус 200 */ ProjectDto;
export type TransferOwnershipApiArg = {
  projectId: string;
  transferOwnershipDto: TransferOwnershipDto;
};
export type ListAssignableAgentsApiResponse =
  /** статус 200 */ AssignableAgentDto[];
export type ListAssignableAgentsApiArg = {
  projectId: string;
};
export type ListIncomingInvitationsApiResponse =
  /** статус 200 */ IncomingInvitationDto[];
export type ListIncomingInvitationsApiArg = void;
export type AcceptInvitationApiResponse = /** статус 200 */ MessageDto;
export type AcceptInvitationApiArg = {
  invitationId: string;
};
export type DeclineInvitationApiResponse = /** статус 200 */ MessageDto;
export type DeclineInvitationApiArg = {
  invitationId: string;
};
export type GetProjectTreeApiResponse = /** статус 200 */ ProjectTreeDto;
export type GetProjectTreeApiArg = {
  projectId: string;
};
export type CreateEpicApiResponse = /** статус 201 */ EpicDto;
export type CreateEpicApiArg = {
  projectId: string;
  createEpicDto: CreateEpicDto;
};
export type UpdateEpicApiResponse = /** статус 200 */ EpicDto;
export type UpdateEpicApiArg = {
  epicId: string;
  updateEpicDto: UpdateEpicDto;
};
export type DeleteEpicApiResponse = unknown;
export type DeleteEpicApiArg = {
  epicId: string;
};
export type CreateStoryApiResponse = /** статус 201 */ StoryDto;
export type CreateStoryApiArg = {
  epicId: string;
  createStoryDto: CreateStoryDto;
};
export type UpdateStoryApiResponse = /** статус 200 */ StoryDto;
export type UpdateStoryApiArg = {
  storyId: string;
  updateStoryDto: UpdateStoryDto;
};
export type DeleteStoryApiResponse = unknown;
export type DeleteStoryApiArg = {
  storyId: string;
};
export type AddStoryDependencyApiResponse =
  /** статус 201 */ StoryDependencyDto;
export type AddStoryDependencyApiArg = {
  storyId: string;
  createStoryDependencyDto: CreateStoryDependencyDto;
};
export type RemoveStoryDependencyApiResponse = unknown;
export type RemoveStoryDependencyApiArg = {
  storyId: string;
  predecessorStoryId: string;
};
export type CreateTaskApiResponse = /** статус 201 */ TaskCardDto;
export type CreateTaskApiArg = {
  storyId: string;
  createTaskDto: CreateTaskDto;
};
export type GetTaskApiResponse = /** статус 200 */ TaskCardDto;
export type GetTaskApiArg = {
  taskId: string;
};
export type UpdateTaskApiResponse = /** статус 200 */ TaskCardDto;
export type UpdateTaskApiArg = {
  taskId: string;
  updateTaskDto: UpdateTaskDto;
};
export type DeleteTaskApiResponse = unknown;
export type DeleteTaskApiArg = {
  taskId: string;
};
export type SetTaskAssigneeApiResponse = /** статус 200 */ TaskCardDto;
export type SetTaskAssigneeApiArg = {
  taskId: string;
  setTaskAssigneeDto: SetTaskAssigneeDto;
};
export type TakeTaskApiResponse = /** статус 200 */ TaskCardDto;
export type TakeTaskApiArg = {
  taskId: string;
  takeTaskDto: TakeTaskDto;
};
export type AddTaskDependencyApiResponse = /** статус 201 */ TaskDependencyDto;
export type AddTaskDependencyApiArg = {
  taskId: string;
  createTaskDependencyDto: CreateTaskDependencyDto;
};
export type RemoveTaskDependencyApiResponse = unknown;
export type RemoveTaskDependencyApiArg = {
  taskId: string;
  predecessorTaskId: string;
};
export type ListStatusesApiResponse = /** статус 200 */ ProjectStatusDto[];
export type ListStatusesApiArg = {
  projectId: string;
};
export type CreateStatusApiResponse = /** статус 201 */ ProjectStatusDto;
export type CreateStatusApiArg = {
  projectId: string;
  statusNameDto: StatusNameDto;
};
export type ReorderStatusesApiResponse = /** статус 200 */ ProjectStatusDto[];
export type ReorderStatusesApiArg = {
  projectId: string;
  reorderStatusesDto: ReorderStatusesDto;
};
export type RenameStatusApiResponse = /** статус 200 */ ProjectStatusDto;
export type RenameStatusApiArg = {
  statusId: string;
  statusNameDto: StatusNameDto;
};
export type DeleteStatusApiResponse = unknown;
export type DeleteStatusApiArg = {
  statusId: string;
};
export type ListBoardsApiResponse = /** статус 200 */ BoardDto[];
export type ListBoardsApiArg = {
  projectId: string;
};
export type CreateBoardApiResponse = /** статус 201 */ BoardDto;
export type CreateBoardApiArg = {
  projectId: string;
  createBoardDto: CreateBoardDto;
};
export type GetBoardApiResponse = /** статус 200 */ BoardViewDto;
export type GetBoardApiArg = {
  boardId: string;
};
export type UpdateBoardApiResponse = /** статус 200 */ BoardDto;
export type UpdateBoardApiArg = {
  boardId: string;
  updateBoardDto: UpdateBoardDto;
};
export type DeleteBoardApiResponse = unknown;
export type DeleteBoardApiArg = {
  boardId: string;
};
export type ListSprintsApiResponse = /** статус 200 */ SprintDto[];
export type ListSprintsApiArg = {
  projectId: string;
};
export type CreateSprintApiResponse = /** статус 201 */ SprintDto;
export type CreateSprintApiArg = {
  projectId: string;
  createSprintDto: CreateSprintDto;
};
export type UpdateSprintApiResponse = /** статус 200 */ SprintDto;
export type UpdateSprintApiArg = {
  sprintId: string;
  updateSprintDto: UpdateSprintDto;
};
export type DeleteSprintApiResponse = unknown;
export type DeleteSprintApiArg = {
  sprintId: string;
};
export type ActivateSprintApiResponse = /** статус 200 */ SprintDto;
export type ActivateSprintApiArg = {
  sprintId: string;
};
export type CompleteSprintApiResponse = /** статус 200 */ SprintDto;
export type CompleteSprintApiArg = {
  sprintId: string;
};
export type AddStoryToSprintApiResponse = /** статус 200 */ SprintDto;
export type AddStoryToSprintApiArg = {
  sprintId: string;
  storyId: string;
};
export type RemoveStoryFromSprintApiResponse = /** статус 200 */ SprintDto;
export type RemoveStoryFromSprintApiArg = {
  sprintId: string;
  storyId: string;
};
export type AddCommentApiResponse = /** статус 201 */ TaskCardDto;
export type AddCommentApiArg = {
  taskId: string;
  commentBodyDto: CommentBodyDto;
};
export type UpdateCommentApiResponse = /** статус 200 */ TaskCardDto;
export type UpdateCommentApiArg = {
  commentId: string;
  commentBodyDto: CommentBodyDto;
};
export type DeleteCommentApiResponse = unknown;
export type DeleteCommentApiArg = {
  commentId: string;
};
export type ListAgentsApiResponse = /** статус 200 */ AgentDto[];
export type ListAgentsApiArg = void;
export type CreateAgentApiResponse = /** статус 201 */ AgentDto;
export type CreateAgentApiArg = {
  agentNameDto: AgentNameDto;
};
export type RenameAgentApiResponse = /** статус 200 */ AgentDto;
export type RenameAgentApiArg = {
  agentId: string;
  agentNameDto: AgentNameDto;
};
export type DeleteAgentApiResponse = unknown;
export type DeleteAgentApiArg = {
  agentId: string;
};
export type ListAgentTokensApiResponse = /** статус 200 */ AgentTokenDto[];
export type ListAgentTokensApiArg = void;
export type IssueAgentTokenApiResponse = /** статус 201 */ IssuedAgentTokenDto;
export type IssueAgentTokenApiArg = {
  issueAgentTokenDto: IssueAgentTokenDto;
};
export type RevokeAgentTokenApiResponse = /** статус 200 */ AgentTokenDto;
export type RevokeAgentTokenApiArg = {
  tokenId: string;
};
export type RegisterResponseDto = {
  message: string;
  email: string;
};
export type RegisterDto = {
  email: string;
  password: string;
  passwordConfirm: string;
};
export type MessageDto = {
  message: string;
};
export type VerifyEmailDto = {
  token: string;
};
export type EmailRequestDto = {
  email: string;
};
export type UserDto = {
  emailVerifiedAt: string | null;
  id: string;
  email: string;
  createdAt: string;
};
export type AuthResponseDto = {
  accessToken: string;
  user: UserDto;
};
export type LoginDto = {
  email: string;
  password: string;
};
export type PasswordResetConfirmDto = {
  token: string;
  password: string;
  passwordConfirm: string;
};
export type ProjectDto = {
  description: string | null;
  closedAt: string | null;
  role: "owner" | "member" | "agent";
  id: string;
  name: string;
  isClosed: boolean;
  ownerUserId: string;
  ownerEmail: string;
  isOwner: boolean;
  epicsCount: number;
  tasksCount: number;
  doneTasksCount: number;
  membersCount: number;
  createdAt: string;
  updatedAt: string;
};
export type CreateProjectDto = {
  name: string;
  description?: string;
};
export type UpdateProjectDto = {
  name?: string;
  description?: string;
};
export type MemberDto = {
  role: "owner" | "member";
  userId: string;
  email: string;
  joinedAt: string;
};
export type InvitationDto = {
  status: "pending" | "accepted" | "declined";
  respondedAt: string | null;
  id: string;
  projectId: string;
  invitedUserId: string;
  invitedUserEmail: string;
  invitedByUserId: string;
  invitedByEmail: string;
  createdAt: string;
};
export type MembersResponseDto = {
  members: MemberDto[];
  invitations: InvitationDto[];
};
export type InviteMemberDto = {
  email: string;
};
export type TransferOwnershipDto = {
  userId: string;
};
export type AssignableAgentDto = {
  id: string;
  name: string;
  ownerUserId: string;
};
export type IncomingInvitationDto = {
  status: "pending" | "accepted" | "declined";
  id: string;
  projectId: string;
  projectName: string;
  invitedByEmail: string;
  createdAt: string;
};
export type SprintBriefDto = {
  status: "planned" | "active" | "completed";
  id: string;
  name: string;
  startDate: string;
  endDate: string;
};
export type StoryDependencyRefDto = {
  sprintId: string | null;
  sprintStatus: ("planned" | "active" | "completed") | null;
  id: string;
  title: string;
};
export type AssigneeDto = {
  type: "user" | "agent";
  email: string | null;
  id: string;
  name: string;
};
export type BlockedByDto = {
  id: string;
  title: string;
};
export type TaskSummaryDto = {
  description: string | null;
  statusSystemKey: ("new" | "done") | null;
  assignee: AssigneeDto | null;
  blockedBy: BlockedByDto[];
  id: string;
  projectId: string;
  storyId: string;
  epicId: string;
  title: string;
  statusId: string;
  statusName: string;
  statusPosition: number;
  blocked: boolean;
  commentsCount: number;
  createdAt: string;
  updatedAt: string;
};
export type StoryDto = {
  sprintId: string | null;
  sprint: SprintBriefDto | null;
  description: string | null;
  storyPoints: number | null;
  id: string;
  epicId: string;
  projectId: string;
  title: string;
  dependencies: StoryDependencyRefDto[];
  tasks: TaskSummaryDto[];
  createdAt: string;
  updatedAt: string;
};
export type EpicNodeDto = {
  description: string | null;
  stories: StoryDto[];
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};
export type ProjectTreeDto = {
  projectId: string;
  epics: EpicNodeDto[];
};
export type EpicDto = {
  description: string | null;
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};
export type CreateEpicDto = {
  title: string;
  description?: string;
};
export type UpdateEpicDto = {
  title?: string;
  description?: string;
};
export type CreateStoryDto = {
  title: string;
  description?: string;
  storyPoints?: (1 | 2 | 3 | 5 | 8 | 13 | 21) | null;
};
export type UpdateStoryDto = {
  title?: string;
  description?: string;
  epicId?: string;
  storyPoints?: (1 | 2 | 3 | 5 | 8 | 13 | 21) | null;
};
export type StoryDependencyDto = {
  storyId: string;
  predecessorStoryId: string;
};
export type CreateStoryDependencyDto = {
  predecessorStoryId: string;
};
export type StoryRefDto = {
  sprintId: string | null;
  sprintName: string | null;
  sprintStatus: ("planned" | "active" | "completed") | null;
  storyPoints: number | null;
  id: string;
  title: string;
  epicId: string;
  epicTitle: string;
};
export type StatusRefDto = {
  systemKey: ("new" | "done") | null;
  id: string;
  name: string;
  position: number;
};
export type TaskPredecessorDto = {
  statusSystemKey: ("new" | "done") | null;
  assignee: AssigneeDto | null;
  id: string;
  title: string;
  statusId: string;
  statusName: string;
};
export type CommentAuthorDto = {
  type: "user" | "agent" | "deleted";
  id: string | null;
  name: string;
};
export type CommentDto = {
  id: string;
  taskId: string;
  body: string;
  author: CommentAuthorDto;
  isOwn: boolean;
  createdAt: string;
  updatedAt: string;
};
export type TaskCardDto = {
  description: string | null;
  statusSystemKey: ("new" | "done") | null;
  assignee: AssigneeDto | null;
  id: string;
  projectId: string;
  title: string;
  statusId: string;
  statusName: string;
  story: StoryRefDto;
  statuses: StatusRefDto[];
  dependencies: TaskPredecessorDto[];
  dependents: TaskPredecessorDto[];
  blocked: boolean;
  blockedBy: TaskPredecessorDto[];
  comments: CommentDto[];
  isDone: boolean;
  createdAt: string;
  updatedAt: string;
};
export type CreateTaskDto = {
  title: string;
  description?: string;
  assigneeUserId?: string | null;
  assigneeAgentId?: string | null;
};
export type UpdateTaskDto = {
  title?: string;
  description?: string;
  statusId?: string;
  assigneeUserId?: string | null;
  assigneeAgentId?: string | null;
};
export type SetTaskAssigneeDto = {
  assigneeUserId?: string | null;
  assigneeAgentId?: string | null;
};
export type TakeTaskDto = {
  statusId?: string;
};
export type TaskDependencyDto = {
  taskId: string;
  predecessorTaskId: string;
};
export type CreateTaskDependencyDto = {
  predecessorTaskId: string;
};
export type ProjectStatusDto = {
  systemKey: ("new" | "done") | null;
  id: string;
  projectId: string;
  name: string;
  position: number;
  tasksCount: number;
  createdAt: string;
  updatedAt: string;
};
export type StatusNameDto = {
  name: string;
};
export type ReorderStatusesDto = {
  statusIds: string[];
};
export type BoardDto = {
  filterType: "all" | "epic" | "sprint";
  filterEpicId: string | null;
  filterSprintId: string | null;
  filterEpicTitle: string | null;
  filterSprintName: string | null;
  filterSprintStatus: ("planned" | "active" | "completed") | null;
  id: string;
  projectId: string;
  name: string;
  taskCount: number;
  createdAt: string;
  updatedAt: string;
};
export type CreateBoardDto = {
  name: string;
  filterType: "all" | "epic" | "sprint";
  filterEpicId?: string | null;
  filterSprintId?: string | null;
};
export type ProjectRefDto = {
  id: string;
  name: string;
  isClosed: boolean;
};
export type BoardViewDto = {
  board: BoardDto;
  project: ProjectRefDto;
  statuses: ProjectStatusDto[];
  tasks: TaskSummaryDto[];
};
export type UpdateBoardDto = {
  name?: string;
  filterType?: "all" | "epic" | "sprint";
  filterEpicId?: string | null;
  filterSprintId?: string | null;
};
export type SprintStoryRefDto = {
  storyPoints: number | null;
  storyId: string;
  title: string;
  epicTitle: string;
};
export type SprintDto = {
  status: "planned" | "active" | "completed";
  id: string;
  projectId: string;
  name: string;
  startDate: string;
  endDate: string;
  storyCount: number;
  totalStoryPoints: number;
  stories: SprintStoryRefDto[];
  createdAt: string;
  updatedAt: string;
};
export type CreateSprintDto = {
  name: string;
  startDate: string;
  endDate: string;
};
export type UpdateSprintDto = {
  name?: string;
  startDate?: string;
  endDate?: string;
};
export type CommentBodyDto = {
  body: string;
};
export type AgentDto = {
  id: string;
  name: string;
  taskCount: number;
  activeTokenCount: number;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
};
export type AgentNameDto = {
  name: string;
};
export type AgentTokenProjectDto = {
  id: string;
  name: string;
  isClosed: boolean;
};
export type AgentTokenDto = {
  revokedAt: string | null;
  id: string;
  agentId: string;
  agentName: string;
  title: string;
  projectIds: string[];
  projects: AgentTokenProjectDto[];
  hasExtraPermission: boolean;
  isRevoked: boolean;
  createdAt: string;
};
export type IssuedAgentTokenDto = {
  revokedAt: string | null;
  id: string;
  agentId: string;
  agentName: string;
  title: string;
  projectIds: string[];
  projects: AgentTokenProjectDto[];
  hasExtraPermission: boolean;
  isRevoked: boolean;
  createdAt: string;
  token: string;
};
export type IssueAgentTokenDto = {
  title: string;
  agentId: string;
  projectIds: string[];
  hasExtraPermission: boolean;
};
export const {
  useRegisterMutation,
  useVerifyEmailMutation,
  useResendVerificationMutation,
  useLoginMutation,
  useRefreshMutation,
  useLogoutMutation,
  useRequestPasswordResetMutation,
  useConfirmPasswordResetMutation,
  useListProjectsQuery,
  useCreateProjectMutation,
  useGetProjectQuery,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
  useCloseProjectMutation,
  useReopenProjectMutation,
  useListProjectMembersQuery,
  useInviteMemberMutation,
  useRemoveMemberMutation,
  useLeaveProjectMutation,
  useTransferOwnershipMutation,
  useListAssignableAgentsQuery,
  useListIncomingInvitationsQuery,
  useAcceptInvitationMutation,
  useDeclineInvitationMutation,
  useGetProjectTreeQuery,
  useCreateEpicMutation,
  useUpdateEpicMutation,
  useDeleteEpicMutation,
  useCreateStoryMutation,
  useUpdateStoryMutation,
  useDeleteStoryMutation,
  useAddStoryDependencyMutation,
  useRemoveStoryDependencyMutation,
  useCreateTaskMutation,
  useGetTaskQuery,
  useUpdateTaskMutation,
  useDeleteTaskMutation,
  useSetTaskAssigneeMutation,
  useTakeTaskMutation,
  useAddTaskDependencyMutation,
  useRemoveTaskDependencyMutation,
  useListStatusesQuery,
  useCreateStatusMutation,
  useReorderStatusesMutation,
  useRenameStatusMutation,
  useDeleteStatusMutation,
  useListBoardsQuery,
  useCreateBoardMutation,
  useGetBoardQuery,
  useUpdateBoardMutation,
  useDeleteBoardMutation,
  useListSprintsQuery,
  useCreateSprintMutation,
  useUpdateSprintMutation,
  useDeleteSprintMutation,
  useActivateSprintMutation,
  useCompleteSprintMutation,
  useAddStoryToSprintMutation,
  useRemoveStoryFromSprintMutation,
  useAddCommentMutation,
  useUpdateCommentMutation,
  useDeleteCommentMutation,
  useListAgentsQuery,
  useCreateAgentMutation,
  useRenameAgentMutation,
  useDeleteAgentMutation,
  useListAgentTokensQuery,
  useIssueAgentTokenMutation,
  useRevokeAgentTokenMutation,
} = injectedRtkApi;
