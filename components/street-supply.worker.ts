// Builds the street and the town for the graphics chip, whatever is nearest to the camera first, and
// hands it straight to the worker that draws: see lib/street/gpu/supply.ts.
import { neighbourhood } from '@/lib/street/model';
import { moved, Supply, type Outlook } from '@/lib/street/gpu/supply';

// So many parcels may be on their way. They are large, and a chip that is busy takes one at a time.
const MOST = 5;

const supply = new Supply((night, loose) => neighbourhood(night, loose ? undefined : []));
let port: MessagePort | undefined, waiting = 0, asked = false, idle = false;
const turns = new MessageChannel();
const wake = () => {
  if (asked || waiting >= MOST) return;
  asked = true;
  turns.port2.postMessage(null);
};
turns.port1.onmessage = () => {
  asked = false;
  const delivery = supply.next();
  idle = !delivery;
  if (!delivery) return;
  waiting++;
  port!.postMessage(delivery, moved(delivery));
  wake();
};
self.onmessage = ({ data }: MessageEvent<MessagePort>) => {
  port = data;
  port.onmessage = ({ data: news }: MessageEvent<Outlook | 'took'>) => {
    if (news === 'took') waiting--;
    else supply.look(news);
    if (news !== 'took' || !idle) wake();
  };
};
