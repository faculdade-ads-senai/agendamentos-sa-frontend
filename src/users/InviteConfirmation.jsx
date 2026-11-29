import React from 'react'
import Modal from '../components/Modal.jsx'
import { buttonClass, secondaryClass } from '../components/Form.jsx'

export default function InviteConfirmation({ user, onConfirm, onClose }) {
  return <Modal title="Gerar convite" onClose={onClose}>
    <p>Gerar um convite de ativação para <strong>{user.nome}</strong>?</p>
    <p className="mt-2 break-all text-sm text-ink/70">{user.email}</p>
    <p className="mt-4 text-sm leading-relaxed">Se esta pessoa já tiver um convite pendente, ele será revogado. Convites de outros usuários permanecem válidos.</p>
    <div className="mt-6 flex flex-wrap gap-3">
      <button type="button" className={secondaryClass} onClick={onClose}>Cancelar</button>
      <button type="button" className={buttonClass} onClick={onConfirm}>Confirmar emissão</button>
    </div>
  </Modal>
}
