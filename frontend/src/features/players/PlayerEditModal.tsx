import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ROLE_LABELS } from '../../lib/api'
import { MAX_PLAYER_NAME_LENGTH } from '../../lib/validation'
import type { GroupRole, Player } from '../../types'
import { Alert, Button, Input, Modal } from '../../components/ui'

/**
 * 玩家弹窗：
 * - 新增：只需姓名
 * - 编辑：姓名 + 账号关联（关联/解除）+ 角色（admin 分配/取消协管）+ 移除/删除
 */
export function PlayerEditModal({
  open,
  onClose,
  groupId,
  player,
  isAdmin,
}: {
  open: boolean
  onClose: () => void
  groupId: string
  /** null = 新增 */
  player: Player | null
  /** 当前用户是否群组 admin（决定能否分配/取消协管） */
  isAdmin: boolean
}) {
  // 由父组件通过 key 重挂载来重置表单状态
  const [name, setName] = useState(player?.name ?? '')
  const [linkUsername, setLinkUsername] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')
  const queryClient = useQueryClient()

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['players', groupId] })
    void queryClient.invalidateQueries({ queryKey: ['group', groupId] })
  }
  const onError = (e: unknown) => setError(e instanceof Error ? e.message : '操作失败，请重试')

  const nameMutation = useMutation({
    mutationFn: () =>
      player ? api.updatePlayer(groupId, player.id, { name }) : api.createPlayer(groupId, { name }),
    onSuccess: () => {
      refresh()
      onClose()
    },
    onError,
  })

  const linkMutation = useMutation({
    mutationFn: () => api.linkPlayer(groupId, player!.id, linkUsername.trim()),
    onSuccess: () => {
      refresh()
      onClose()
    },
    onError,
  })

  const unlinkMutation = useMutation({
    mutationFn: () => api.linkPlayer(groupId, player!.id, null),
    onSuccess: () => {
      refresh()
      onClose()
    },
    onError,
  })

  const roleMutation = useMutation({
    mutationFn: (role: 'admin_user' | 'member') => api.assignRole(groupId, player!.id, role),
    onSuccess: () => {
      refresh()
      onClose()
    },
    onError,
  })

  const removeMutation = useMutation({
    mutationFn: () => api.deletePlayer(groupId, player!.id),
    onSuccess: () => {
      refresh()
      onClose()
    },
    onError,
  })

  const onSubmitName = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    nameMutation.mutate()
  }

  // ---------- 新增 ----------
  if (!player) {
    return (
      <Modal open={open} onClose={onClose} title="新增玩家">
        <form onSubmit={onSubmitName} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Input
            label="姓名"
            name="player-name"
            placeholder="例如：阿伦"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_PLAYER_NAME_LENGTH}
            autoFocus
          />
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" className="flex-1" loading={nameMutation.isPending} disabled={!name.trim()}>
              保存
            </Button>
          </div>
        </form>
      </Modal>
    )
  }

  // ---------- 编辑 ----------
  const canRemove = isAdmin || !player.userId
  const role: GroupRole = player.role ?? 'member'

  return (
    <Modal open={open} onClose={onClose} title={`编辑玩家「${player.name}」`}>
      <div className="space-y-5">
        {error && <Alert>{error}</Alert>}

        {/* 姓名 */}
        <form onSubmit={onSubmitName} className="space-y-3">
          <Input
            label="姓名"
            name="player-name"
            hint={player.userId ? '这是该玩家在本群组内的昵称，修改不影响其账号用户名' : undefined}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_PLAYER_NAME_LENGTH}
          />
          <Button
            variant="outline"
            className="w-full"
            type="submit"
            loading={nameMutation.isPending}
            disabled={!name.trim() || name.trim() === player.name}
          >
            保存姓名
          </Button>
        </form>

        {/* 账号关联 */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-muted">账号关联</p>
          {player.linkedUsername ? (
            <>
              <p className="text-sm text-ink">
                已关联账号：<span className="font-medium">{player.linkedUsername}</span>
              </p>
              <Button variant="outline" className="w-full text-danger" loading={unlinkMutation.isPending} onClick={() => unlinkMutation.mutate()}>
                解除关联
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">未关联账号。关联后对方登录时会看到本群组，并能参与评论。</p>
              <div className="flex items-start gap-2">
                <Input
                  className="flex-1"
                  name="link-username"
                  placeholder="输入对方已注册的用户名"
                  value={linkUsername}
                  onChange={(e) => setLinkUsername(e.target.value)}
                />
                <Button
                  variant="outline"
                  className="h-10 shrink-0"
                  loading={linkMutation.isPending}
                  disabled={!linkUsername.trim()}
                  onClick={() => linkMutation.mutate()}
                >
                  关联
                </Button>
              </div>
            </>
          )}
        </div>

        {/* 角色（仅 admin 可见） */}
        {isAdmin && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted">角色</p>
            {!player.userId ? (
              <p className="text-sm text-muted">关联账号后可设置协管。</p>
            ) : role === 'admin' ? (
              <p className="text-sm text-muted">群组管理员，角色不可更改。</p>
            ) : (
              <>
                <p className="text-sm text-ink">当前角色：{ROLE_LABELS[role]}</p>
                <Button
                  className="w-full"
                  variant={role === 'admin_user' ? 'outline' : 'primary'}
                  loading={roleMutation.isPending}
                  onClick={() => roleMutation.mutate(role === 'admin_user' ? 'member' : 'admin_user')}
                >
                  {role === 'admin_user' ? '取消协管' : '设为协管'}
                </Button>
              </>
            )}
          </div>
        )}

        {/* 移除 / 删除 */}
        {canRemove && (
          <div className="space-y-2.5 border-t border-line pt-4">
            {confirmRemove ? (
              <>
                <p className="text-sm text-muted">
                  {player.userId
                    ? `移除「${player.name}」后，对方将不再看到本群组；其历史场次与评论会保留。`
                    : `删除玩家档案「${player.name}」后，历史场次中的记录会保留其名字。`}
                </p>
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" onClick={() => setConfirmRemove(false)}>
                    取消
                  </Button>
                  <Button variant="danger" className="flex-1" loading={removeMutation.isPending} onClick={() => removeMutation.mutate()}>
                    {player.userId ? '确认移除' : '确认删除'}
                  </Button>
                </div>
              </>
            ) : (
              <Button variant="outline" className="w-full text-danger" onClick={() => setConfirmRemove(true)}>
                {player.userId ? '移除成员' : '删除玩家'}
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
