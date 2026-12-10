import { telefoneLegivel } from '@/lib/laura/avisos-plataforma'

/**
 * Roteiro para a equipe ligar o número de um cliente novo na conta (portfólio) da plataforma,
 * enquanto a conexão pelo próprio dono (cadastro incorporado da Meta) não está liberada.
 */
export function PassoAPasso({ telefone, waba }: { telefone: string | null; waba: string | null }) {
  const numero = telefone ? telefoneLegivel(telefone) : 'o número do cliente'
  const gerenciador = waba
    ? `https://business.facebook.com/wa/manage/phone-numbers/?waba_id=${waba}`
    : 'https://business.facebook.com/wa/manage/phone-numbers/'
  return (
    <details className="detalhe" open={!!telefone}>
      <summary>Passo a passo para ligar {numero}</summary>
      <ol className="passo-a-passo">
        <li>
          Combine com o dono: até a conexão pelo próprio celular ser liberada pela Meta, o número ligado aqui
          <strong> sai do aplicativo WhatsApp do celular</strong>. Se ele quer continuar usando o WhatsApp no celular, peça um
          chip novo para a Laura. Se for usar o número atual, ele precisa apagar a conta no aplicativo antes (Configurações →
          Conta → Apagar conta).
        </li>
        <li>
          Abra o{' '}
          <a href={gerenciador} target="_blank" rel="noopener noreferrer">
            Gerenciador do WhatsApp
          </a>
          {waba ? (
            <>
              {' '}na conta <span className="numero">{waba}</span>
            </>
          ) : null}{' '}
          e toque em <strong>Adicionar número de telefone</strong>. Se a Meta não deixar adicionar por limite de números,
          o portfólio da plataforma precisa passar pela verificação do negócio.
        </li>
        <li>Nome de exibição: o nome da empresa, igual ao do site e da fachada (a Meta recusa nome diferente do negócio).</li>
        <li>
          Digite {numero} e escolha receber o código por SMS ou ligação. Ligue para o dono na hora: ele lê o código e você
          digita.
        </li>
        <li>
          Na lista de números, copie o <strong>ID do número de telefone</strong> e cole no formulário abaixo. O ID da conta já
          vem preenchido.
        </li>
        <li>
          Toque em <strong>Ligar este número</strong>. A Laura registra o número e manda os modelos de mensagem para a Meta;
          a lista &quot;Modelos na Meta&quot; nesta página mostra quando forem aprovados.
        </li>
        <li>Teste: mande &quot;oi&quot; do seu celular para {numero} e veja a Laura responder. Depois avise o dono.</li>
      </ol>
    </details>
  )
}
