import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FieldErrorDto {
  field: string;
  message: string;
}

export class ProblemDetailsDto {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  @ApiPropertyOptional({ type: [FieldErrorDto] })
  errors?: FieldErrorDto[];
}

export class MessageDto {
  message: string;
}

export class UserDto {
  id: string;
  email: string;
  @ApiProperty({ type: String, nullable: true })
  emailVerifiedAt: string | null;
  createdAt: string;
}

export class AuthResponseDto {
  accessToken: string;
  user: UserDto;
}

export class RegisterResponseDto {
  message: string;
  email: string;
}

export class ProjectDto {
  id: string;
  name: string;
  @ApiProperty({ type: String, nullable: true })
  description: string | null;
  isClosed: boolean;
  @ApiProperty({ type: String, nullable: true })
  closedAt: string | null;
  ownerUserId: string;
  ownerEmail: string;
  @ApiProperty({ enum: ['owner', 'member', 'agent'] })
  role: string;
  isOwner: boolean;
  epicsCount: number;
  tasksCount: number;
  doneTasksCount: number;
  membersCount: number;
  createdAt: string;
  updatedAt: string;
}

export class MemberDto {
  userId: string;
  email: string;
  @ApiProperty({ enum: ['owner', 'member'] })
  role: string;
  joinedAt: string;
}

export class InvitationDto {
  id: string;
  projectId: string;
  invitedUserId: string;
  invitedUserEmail: string;
  invitedByUserId: string;
  invitedByEmail: string;
  @ApiProperty({ enum: ['pending', 'accepted', 'declined'] })
  status: string;
  createdAt: string;
  @ApiProperty({ type: String, nullable: true })
  respondedAt: string | null;
}

export class IncomingInvitationDto {
  id: string;
  projectId: string;
  projectName: string;
  invitedByEmail: string;
  @ApiProperty({ enum: ['pending', 'accepted', 'declined'] })
  status: string;
  createdAt: string;
}

export class AssignableAgentDto {
  id: string;
  name: string;
  ownerUserId: string;
}

export class MembersResponseDto {
  members: MemberDto[];
  invitations: InvitationDto[];
}

export class StatusRefDto {
  id: string;
  name: string;
  @ApiProperty({ enum: ['new', 'done'], nullable: true })
  systemKey: string | null;
  position: number;
}

export class ProjectStatusDto {
  id: string;
  projectId: string;
  name: string;
  @ApiProperty({ enum: ['new', 'done'], nullable: true })
  systemKey: string | null;
  position: number;
  tasksCount: number;
  createdAt: string;
  updatedAt: string;
}

export class AssigneeDto {
  @ApiProperty({ enum: ['user', 'agent'] })
  type: string;
  id: string;
  name: string;
  @ApiProperty({ type: String, nullable: true })
  email: string | null;
}

export class BlockedByDto {
  id: string;
  title: string;
}

export class TaskSummaryDto {
  id: string;
  projectId: string;
  storyId: string;
  epicId: string;
  title: string;
  @ApiProperty({ type: String, nullable: true })
  description: string | null;
  statusId: string;
  statusName: string;
  @ApiProperty({ enum: ['new', 'done'], nullable: true })
  statusSystemKey: string | null;
  statusPosition: number;
  @ApiProperty({ type: () => AssigneeDto, nullable: true })
  assignee: AssigneeDto | null;
  blocked: boolean;
  @ApiProperty({ type: [BlockedByDto] })
  blockedBy: BlockedByDto[];
  commentsCount: number;
  createdAt: string;
  updatedAt: string;
}

export class EpicDto {
  id: string;
  projectId: string;
  title: string;
  @ApiProperty({ type: String, nullable: true })
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export class SprintBriefDto {
  id: string;
  name: string;
  @ApiProperty({ enum: ['planned', 'active', 'completed'] })
  status: string;
  startDate: string;
  endDate: string;
}

export class StoryDependencyRefDto {
  id: string;
  title: string;
  @ApiProperty({ type: String, nullable: true })
  sprintId: string | null;
  @ApiProperty({ enum: ['planned', 'active', 'completed'], nullable: true })
  sprintStatus: string | null;
}

export class StoryDto {
  id: string;
  epicId: string;
  projectId: string;
  @ApiProperty({ type: String, nullable: true })
  sprintId: string | null;
  @ApiProperty({ type: () => SprintBriefDto, nullable: true })
  sprint: SprintBriefDto | null;
  title: string;
  @ApiProperty({ type: String, nullable: true })
  description: string | null;
  @ApiProperty({ type: Number, nullable: true })
  storyPoints: number | null;
  dependencies: StoryDependencyRefDto[];
  tasks: TaskSummaryDto[];
  createdAt: string;
  updatedAt: string;
}

export class EpicNodeDto extends EpicDto {
  stories: StoryDto[];
}

export class ProjectTreeDto {
  projectId: string;
  epics: EpicNodeDto[];
}

export class StoryRefDto {
  id: string;
  title: string;
  epicId: string;
  epicTitle: string;
  @ApiProperty({ type: String, nullable: true })
  sprintId: string | null;
  @ApiProperty({ type: String, nullable: true })
  sprintName: string | null;
  @ApiProperty({ enum: ['planned', 'active', 'completed'], nullable: true })
  sprintStatus: string | null;
  @ApiProperty({ type: Number, nullable: true })
  storyPoints: number | null;
}

export class TaskPredecessorDto {
  id: string;
  title: string;
  statusId: string;
  statusName: string;
  @ApiProperty({ enum: ['new', 'done'], nullable: true })
  statusSystemKey: string | null;
  @ApiProperty({ type: () => AssigneeDto, nullable: true })
  assignee: AssigneeDto | null;
}

export class CommentAuthorDto {
  @ApiProperty({ enum: ['user', 'agent', 'deleted'] })
  type: string;
  @ApiProperty({ type: String, nullable: true })
  id: string | null;
  name: string;
}

export class CommentDto {
  id: string;
  taskId: string;
  body: string;
  author: CommentAuthorDto;
  isOwn: boolean;
  createdAt: string;
  updatedAt: string;
}

export class TaskCardDto {
  id: string;
  projectId: string;
  title: string;
  @ApiProperty({ type: String, nullable: true })
  description: string | null;
  statusId: string;
  statusName: string;
  @ApiProperty({ enum: ['new', 'done'], nullable: true })
  statusSystemKey: string | null;
  story: StoryRefDto;
  @ApiProperty({ type: () => AssigneeDto, nullable: true })
  assignee: AssigneeDto | null;
  statuses: StatusRefDto[];
  dependencies: TaskPredecessorDto[];
  dependents: TaskPredecessorDto[];
  blocked: boolean;
  blockedBy: TaskPredecessorDto[];
  comments: CommentDto[];
  isDone: boolean;
  createdAt: string;
  updatedAt: string;
}

export class TaskDependencyDto {
  taskId: string;
  predecessorTaskId: string;
}

export class StoryDependencyDto {
  storyId: string;
  predecessorStoryId: string;
}

export class ProjectRefDto {
  id: string;
  name: string;
  isClosed: boolean;
}

export class BoardDto {
  id: string;
  projectId: string;
  name: string;
  @ApiProperty({ enum: ['all', 'epic', 'sprint'] })
  filterType: string;
  @ApiProperty({ type: String, nullable: true })
  filterEpicId: string | null;
  @ApiProperty({ type: String, nullable: true })
  filterSprintId: string | null;
  @ApiProperty({ type: String, nullable: true })
  filterEpicTitle: string | null;
  @ApiProperty({ type: String, nullable: true })
  filterSprintName: string | null;
  @ApiProperty({ enum: ['planned', 'active', 'completed'], nullable: true })
  filterSprintStatus: string | null;
  taskCount: number;
  createdAt: string;
  updatedAt: string;
}

export class BoardViewDto {
  board: BoardDto;
  project: ProjectRefDto;
  statuses: ProjectStatusDto[];
  tasks: TaskSummaryDto[];
}

export class SprintStoryRefDto {
  storyId: string;
  title: string;
  epicTitle: string;
  @ApiProperty({ type: Number, nullable: true })
  storyPoints: number | null;
}

export class SprintDto {
  id: string;
  projectId: string;
  name: string;
  startDate: string;
  endDate: string;
  @ApiProperty({ enum: ['planned', 'active', 'completed'] })
  status: string;
  storyCount: number;
  totalStoryPoints: number;
  stories: SprintStoryRefDto[];
  createdAt: string;
  updatedAt: string;
}

export class AgentDto {
  id: string;
  name: string;
  taskCount: number;
  activeTokenCount: number;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
}

export class AgentTokenProjectDto {
  id: string;
  name: string;
  isClosed: boolean;
}

export class AgentTokenDto {
  id: string;
  agentId: string;
  agentName: string;
  title: string;
  projectIds: string[];
  projects: AgentTokenProjectDto[];
  hasExtraPermission: boolean;
  isRevoked: boolean;
  @ApiProperty({ type: String, nullable: true })
  revokedAt: string | null;
  createdAt: string;
}

export class IssuedAgentTokenDto extends AgentTokenDto {
  token: string;
}
