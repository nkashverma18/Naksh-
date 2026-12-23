import { Guild, GuildMember, PermissionFlagsBits, Role } from 'discord.js';

export interface HierarchyCheckResult {
  ok: boolean;
  reason?: string;
}

export function isActualOwner(guild: Guild, userId: string): boolean {
  return guild.ownerId === userId;
}

export function canModerate(moderator: GuildMember, target: GuildMember, botMember: GuildMember): HierarchyCheckResult {
  if (target.id === moderator.guild.ownerId) {
    return { ok: false, reason: 'Cannot moderate the server owner.' };
  }
  if (target.id === botMember.id) {
    return { ok: false, reason: 'I cannot moderate myself.' };
  }
  if (target.id === moderator.id) {
    return { ok: false, reason: 'You cannot moderate yourself.' };
  }
  if (moderator.id !== moderator.guild.ownerId && target.roles.highest.position >= moderator.roles.highest.position) {
    return { ok: false, reason: 'Target member has an equal or higher role than you.' };
  }
  if (target.roles.highest.position >= botMember.roles.highest.position) {
    return { ok: false, reason: 'Target member has an equal or higher role than Veltrix. Move the Veltrix role higher.' };
  }
  return { ok: true };
}

export function botCanManageRole(botMember: GuildMember, role: Role): HierarchyCheckResult {
  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return { ok: false, reason: 'Veltrix lacks the Manage Roles permission.' };
  }
  if (role.managed) {
    return { ok: false, reason: `Role "${role.name}" is managed by an integration and cannot be manually assigned.` };
  }
  if (role.position >= botMember.roles.highest.position) {
    return { ok: false, reason: `Role "${role.name}" is equal to or higher than Veltrix's highest role.` };
  }
  return { ok: true };
}

export function memberCanManageRole(actor: GuildMember, role: Role): HierarchyCheckResult {
  if (actor.id === actor.guild.ownerId) return { ok: true };
  if (!actor.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return { ok: false, reason: 'You lack the Manage Roles permission.' };
  }
  if (role.position >= actor.roles.highest.position) {
    return { ok: false, reason: `Role "${role.name}" is equal to or higher than your highest role.` };
  }
  return { ok: true };
}
