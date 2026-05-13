// ENVIO handler docs: https://docs.envio.dev/docs/HyperIndex/event-handlers
// Run `envio codegen` after schema or config changes to regenerate types.
import { MockToken_Transfer_handler } from '../generated/src/Handlers.gen';
import type { Transfer, TokenHolder } from '../generated/src/Types.gen';

MockToken_Transfer_handler(async ({ event, context }) => {
  const { from, to, value } = event.params;

  // Write immutable Transfer log
  context.Transfer.set({
    id: `${event.transaction.hash}-${event.logIndex}`,
    from: from.toLowerCase(),
    to: to.toLowerCase(),
    value: BigInt(value),
    blockNumber: BigInt(event.block.number),
    txHash: event.transaction.hash,
    timestamp: BigInt(event.block.timestamp),
  } satisfies Transfer);

  // Update sender balance (skip zero address — that's a mint)
  if (from !== '0x0000000000000000000000000000000000000000') {
    const sender = await context.TokenHolder.get(from.toLowerCase());
    context.TokenHolder.set({
      id: from.toLowerCase(),
      balance: (sender?.balance ?? 0n) - BigInt(value),
    } satisfies TokenHolder);
  }

  // Update recipient balance (skip zero address — that's a burn)
  if (to !== '0x0000000000000000000000000000000000000000') {
    const recipient = await context.TokenHolder.get(to.toLowerCase());
    context.TokenHolder.set({
      id: to.toLowerCase(),
      balance: (recipient?.balance ?? 0n) + BigInt(value),
    } satisfies TokenHolder);
  }
});
