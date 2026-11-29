import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { Button, ConfirmModal, Spinner } from '../../components/ui'
import { api, ROLE_LABELS } from '../../lib/api'
import { perPlayerPerGame } from '../../lib/analysis'
import type { GroupDetail, Player } from '../../types'
import { WinRateBars } from '../analysis/WinRateBars'
import { PlayerEditModal } from './PlayerEditModal'

const EMPTY_SESSIONS: never[] = []
const EMPTY_GAMES: never[] = []

export function PlayersPanel({ group }: { group: GroupDetail }) {
  const isManager = group.role === 'admin' || group.role === 'admin_user'
  const isAdmin = group.role === 'admin'
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const playersQuery = useQuery({ queryKey: ['players', group.id], queryFn: () => api.listPlayers(group.id) })
  const sessionsQuery = useQuery({ queryKey: ['sessions', group.id], queryFn: () => api.listSessions(group.id) })
  const gamesQuery = useQuery({ queryKey: ['games', group.id], queryFn: () => api.listGames(group.id) })
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null)

  const sessions = sessionsQuery.data ?? EMPTY_SESSIONS
  const games = gamesQuery.data ?? EMPTY_GAMES

  const statsByPlayer = useMemo(() => {
    const map = new Map<string, ReturnType<typeof perPlayerPerGame>>()
    for (const player of playersQuery.data ?? EMPTY_GAMES) {
      map.set(player.id, perPlayerPerGame(sessions, games, player.id))
    }
    return map
  }, [playersQuery.data, sessions, games])

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Player | null>(null)
  const [disbandOpen, setDisbandOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const disbandMutation = useMutation({
    mutationFn: () => api.disbandGroup(group.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] })
      navigate('/', { replace: true })
    },
  })

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(group.groupId)
      setCopied(true)
    } catch {
      // 剪贴板不可用时静默忽略
    }
  }

  const players = playersQuery.data ?? []

  return (
    <section>
      {isAdmin && (
        <div className="mb-4 rounded-lg border border-line bg-surface p-3.5">
          <p className="text-xs font-medium text-muted">群组信息（仅管理员可见）</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <code className="flex-1 rounded-lg border border-line bg-bg px-3 py-1.5 text-center font-mono text-base font-semibold tracking-[0.2em] text-ink">
              {group.groupId}
            </code>
            <Button variant="outline" className="h-9" onClick={() => void copyId()}>
              {copied ? '已复制' : '复制'}
            </Button>
            <Button variant="outline" className="h-9 text-danger" onClick={() => setDisbandOpen(true)}>
              解散群组
            </Button>
          </div>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted">
          玩家 <span className="text-ink">{players.length}</span>
        </h2>
        {isManager && (
          <Button
            className="h-9"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            新增玩家
          </Button>
        )}
      </div>

      {playersQuery.isPending ? (
        <div className="flex justify-center py-12 text-muted">
          <Spinner className="h-5 w-5" />
        </div>
      ) : players.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line px-6 py-10 text-center">
          <p className="text-sm text-muted">还没有玩家</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {players.map((player) => {
            const isMe = player.userId === user?.id
            const expanded = expandedPlayerId === player.id
            return (
              <li key={player.id} className="rounded-lg border border-line bg-surface p-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg text-sm font-semibold text-primary" aria-hidden="true">
                    {player.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                      <span className="truncate">{player.name}</span>
                      {isMe && <span className="shrink-0 rounded-md bg-bg px-1.5 py-0.5 text-xs text-muted">我</span>}
                      {player.role === 'admin' && (
                        <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-xs text-primary">{ROLE_LABELS.admin}</span>
                      )}
                      {player.role === 'admin_user' && (
                        <span className="shrink-0 rounded-md bg-bg px-1.5 py-0.5 text-xs text-muted">{ROLE_LABELS.admin_user}</span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {player.linkedUsername ? `账号：${player.linkedUsername}` : '未关联账号'}
                    </p>
                  </div>
                  {isManager && (
                    <Button
                      variant="ghost"
                      className="h-8 shrink-0 px-2 text-xs"
                      onClick={() => {
                        setEditing(player)
                        setFormOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                  )}
                  <button
                    type="button"
                    aria-label={`查看${player.name}胜率`}
                    aria-expanded={expanded}
                    onClick={() => setExpandedPlayerId(expanded ? null : player.id)}
                    className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-lg px-1.5 text-xs text-muted transition-colors hover:bg-bg hover:text-ink"
                  >
                    胜率
                    <svg
                      className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`}
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
                {expanded && (
                  <div className="mt-3 border-t border-line pt-3">
                    <p className="mb-2 text-xs font-medium text-muted">各桌游胜率</p>
                    <WinRateBars
                      rows={(statsByPlayer.get(player.id) ?? []).map((row) => ({
                        name: row.gameName,
                        winRate: row.winRate,
                        wins: row.wins,
                        played: row.played,
                      }))}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <PlayerEditModal
        key={`${formOpen ? 'open' : 'closed'}-${editing?.id ?? 'new'}`}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        groupId={group.id}
        player={editing}
        isAdmin={isAdmin}
      />
      <ConfirmModal
        open={disbandOpen}
        onClose={() => setDisbandOpen(false)}
        onConfirm={() => disbandMutation.mutate()}
        loading={disbandMutation.isPending}
        title="解散群组"
        confirmLabel="解散"
        message="解散后所有成员将无法访问本群组，数据无法恢复。确认解散？"
      />
    </section>
  )
}
