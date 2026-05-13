import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { parseUnits, formatUnits } from 'viem';
import {
  useTokenInfo,
  useTokenBalance,
  useTransferEvents,
  useTokenFaucet,
  useTokenTransfer,
} from '../hooks/useToken';

export function TokenCard() {
  const { address, isConnected } = useAccount();
  const { data: info, isLoading: infoLoading, error: infoError } = useTokenInfo();
  const { data: balance, refetch: refetchBalance } = useTokenBalance(address);
  const { data: transfers, error: transfersError } = useTransferEvents();
  const faucet = useTokenFaucet();
  const transfer = useTokenTransfer();

  const [toAddr, setToAddr] = useState('');
  const [amount, setAmount] = useState('');

  // Refetch balance after successful transactions
  useEffect(() => {
    if (faucet.isSuccess || transfer.isSuccess) {
      refetchBalance();
      setToAddr('');
      setAmount('');
    }
  }, [faucet.isSuccess, transfer.isSuccess, refetchBalance]);

  if (!isConnected) {
    return (
      <div className="card">
        <p>Connect your wallet to interact with MockToken.</p>
      </div>
    );
  }

  const isPending = faucet.isPending || transfer.isPending;
  const isSuccess = faucet.isSuccess || transfer.isSuccess;
  const writeError = faucet.error ?? transfer.error;

  const decimals = info?.decimals ?? 18;

  function handleTransfer() {
    if (!toAddr || !amount) return;
    try {
      const parsed = parseUnits(amount, decimals);
      transfer.write(toAddr as `0x${string}`, parsed);
    } catch {
      // invalid input — ignore
    }
  }

  return (
    <div className="card">
      <h2>
        {infoLoading ? '…' : `${info?.name ?? 'Token'} (${info?.symbol ?? '?'})`}
      </h2>

      {infoError ? (
        <p className="error">Backend unreachable — is the backend running?</p>
      ) : (
        <p className="count">{balance ? balance.formatted : '…'}</p>
      )}
      <p className="meta">Your {info?.symbol ?? 'MOCK'} balance</p>

      {/* Faucet */}
      <div className="actions">
        <button onClick={faucet.write} disabled={isPending}>
          {faucet.isPending ? 'Confirming…' : 'Drip 1 000 MOCK'}
        </button>
      </div>

      {/* Transfer */}
      <div className="transfer-form">
        <input
          className="input"
          placeholder="Recipient (0x…)"
          value={toAddr}
          onChange={(e) => setToAddr(e.target.value)}
          disabled={isPending}
        />
        <div className="input-row">
          <input
            className="input"
            placeholder="Amount"
            type="number"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={isPending}
          />
          <button onClick={handleTransfer} disabled={isPending || !toAddr || !amount}>
            {transfer.isPending ? 'Confirming…' : 'Send'}
          </button>
        </div>
      </div>

      {isSuccess && <p className="success">Transaction confirmed ✓</p>}
      {writeError && <p className="error">{writeError.message}</p>}

      <p className="meta">
        Total supply: {info ? formatUnits(BigInt(info.totalSupply), decimals) : '…'} {info?.symbol}
      </p>

      {/* Transfer history from indexer */}
      {transfersError ? (
        <p className="meta">Events: {transfersError.message}</p>
      ) : transfers && transfers.length > 0 ? (
        <div className="events">
          <h3>Recent Transfers</h3>
          <ul>
            {[...transfers].reverse().slice(0, 5).map((ev) => (
              <li key={ev.txHash + ev.blockNumber}>
                <span className="ev-value">
                  {formatUnits(BigInt(ev.value), decimals)}
                </span>
                <span className="ev-by">
                  {ev.from.slice(0, 6)}…{ev.from.slice(-4)} → {ev.to.slice(0, 6)}…{ev.to.slice(-4)}
                </span>
                <span className="ev-block">block {ev.blockNumber}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
