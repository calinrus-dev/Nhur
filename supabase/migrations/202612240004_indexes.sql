-- Deleting an account, a Space or a Channel looks for the rows that point to it. Without these it reads whole tables.
begin;

create index entries_author on nhur_private.entries(author_id);
create index entries_space on nhur_private.entries(space_id);
create index entries_channel on nhur_private.entries(channel_id);
create index wiki_pages_reviewer on nhur_private.wiki_pages(reviewed_by) where reviewed_by is not null;
create index space_invitations_creator on nhur_private.space_invitations(creator_id);
create index invitation_redemptions_account on nhur_private.invitation_redemptions(account_id);
create index moderation_actions_reviser on nhur_private.moderation_actions(revoked_by) where revoked_by is not null;
create index report_decisions_actor on nhur_private.report_decisions(actor_id);
create index report_decisions_entry on nhur_private.report_decisions(entry_id);
-- The same columns as `memberships_space`.
drop index nhur_private.memberships_by_space;
commit;
