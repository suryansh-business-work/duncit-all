/** One update to every follower. The rules live in @duncit/forms/schemas, shared with the native app; the panel keeps its own short names. */
export {
  CLUB_WA_UPDATE_MAX as UPDATE_MAX,
  CLUB_WA_UPDATE_MIN as UPDATE_MIN,
  makeClubWaFollowerMessageSchema as followerMessageSchema,
  toClubWaFollowerMessageInput as toFollowerMessageInput,
  type ClubWaFollowerMessageValues as FollowerMessageForm,
  type ClubWaFollowerMessages as FollowerMessageMessages,
} from '@duncit/forms/schemas';
