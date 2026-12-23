import { useParams } from 'react-router';
import NotetakerMeetingDetail from './NotetakerMeetingDetail';

/** The route element for `${basePath}/:id`: the meeting the address names. */
export default function NotetakerMeetingPage({ basePath = '/notetaker' }: Readonly<{ basePath?: string }>) {
  const { id = '' } = useParams<{ id: string }>();
  return <NotetakerMeetingDetail key={id} id={id} basePath={basePath} />;
}
