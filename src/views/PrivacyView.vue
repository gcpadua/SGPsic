<script setup>
import { RouterLink } from 'vue-router'
import { APP_ENV } from '../config/env'
import { psychologistName } from '../services/database'

const contactEmail = APP_ENV.contactEmail
const feedbackFormUrl = APP_ENV.feedbackFormUrl
const githubRepoUrl = APP_ENV.githubRepoUrl
const githubIssuesUrl = APP_ENV.githubIssuesUrl
</script>

<template>
  <main :class="psychologistName ? 'page' : 'legal-page'">
    <div class="legal-container">
      <div class="toolbar">
        <div>
          <h2>Política de Privacidade</h2>
          <p class="page-header-subtitle">Arquitetura Local-First, Criptografia e Uso Limitado do Google OAuth</p>
        </div>
        <div class="row-actions">
          <RouterLink to="/tos" class="btn-ghost legal-link">Termos de Serviço</RouterLink>
          <RouterLink to="/" class="btn-primary legal-link">
            {{ psychologistName ? 'Voltar ao painel' : 'Ir para o início' }}
          </RouterLink>
        </div>
      </div>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">database</span>
          <h3>1. Arquitetura Local (Local-First) e Armazenamento de Dados</h3>
        </div>
        <p>
          O SGPsic é um sistema de código aberto (FOSS) projetado sob a arquitetura <em>Local-First</em>.
          Todo o processamento e armazenamento de informações — incluindo cadastros de pacientes, CPF,
          telefones, agendamentos, valores de sessões e prontuários clínicos — ocorrem exclusivamente
          no navegador do próprio dispositivo do usuário, utilizando banco de dados SQLite local
          (IndexedDB e localStorage).
        </p>
        <p>
          Nenhum dado pessoal, clínico, financeiro ou chave de criptografia inserido no aplicativo é
          transmitido, coletado, processado ou armazenado em servidores pertencentes ao desenvolvedor.
        </p>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">enhanced_encryption</span>
          <h3>2. Criptografia Local do Banco de Dados e Uso do Identificador Google</h3>
        </div>
        <p>
          O aplicativo disponibiliza, de forma opcional, a criptografia local do banco de dados utilizando
          o padrão <strong>AES-256-GCM</strong> e derivação de chaves via <strong>PBKDF2 (SHA-256)</strong>,
          executados inteiramente no navegador do usuário (<em>Zero-Knowledge</em>).
        </p>
        <ul class="legal-list">
          <li>
            <strong>Sistema de Duas Chaves (Senha + Conta Google):</strong> Quando a criptografia está ativa,
            a chave mestra do banco de dados pode ser protegida simultaneamente por duas chaves de desbloqueio:
            (1) uma senha definida pelo usuário (ou gerada automaticamente como senha de recuperação) e
            (2) uma chave derivada a partir do identificador único e fixo da conta Google do usuário
            (<code>permissionId</code> / <code>sub</code>).
          </li>
          <li>
            <strong>Finalidade Exclusiva do Identificador Google na Criptografia:</strong> Caso o usuário
            esteja conectado ao Google Drive, o identificador fixo de sua conta Google é lido localmente
            pelo navegador e submetido a funções criptográficas de hash (<code>SHA-256</code> e <code>PBKDF2</code>)
            exclusivamente para permitir o desbloqueio automático do banco de dados enquanto autenticado,
            dispensando a digitação manual da senha a cada acesso.
          </li>
          <li>
            <strong>Ausência de Coleta de Senhas e Chaves:</strong> Nem a senha do usuário, nem o identificador
            da conta Google ou as chaves criptográficas derivadas são enviados a servidores externos ou ao
            desenvolvedor.
          </li>
        </ul>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">cloud_sync</span>
          <h3>3. Integração com o Google Drive</h3>
        </div>
        <p>
          O aplicativo oferece integração opcional com o Google Drive para fins de backup e sincronização
          do banco de dados entre dispositivos do próprio usuário, utilizando o escopo restrito
          <code>https://www.googleapis.com/auth/drive.file</code>.
        </p>
        <p>
          Ao conectar sua conta Google:
        </p>
        <ul class="legal-list">
          <li>
            O aplicativo acessa única e exclusivamente os arquivos de banco de dados criados pelo
            próprio SGPsic (<code>sgpsic_database.sqlite</code> e <code>sgpsic_database.sqlite.old</code>) no seu Google Drive,
            além dos metadados básicos de identificação do usuário da sessão ativa para validação e
            vinculação da chave local de criptografia.
          </li>
          <li>
            Caso a criptografia esteja ativada nas Configurações, o arquivo enviado ao seu Google Drive
            já segue criptografado ponta a ponta (<code>AES-256-GCM</code>).
          </li>
          <li>
            O aplicativo não possui permissão para visualizar, ler, modificar ou excluir quaisquer outros
            arquivos ou pastas existentes no seu Google Drive.
          </li>
          <li>
            A transferência dos arquivos ocorre diretamente entre o seu navegador e os servidores
            oficiais do Google via conexões criptografadas (HTTPS), sem intermediários.
          </li>
        </ul>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">shield_lock</span>
          <h3>4. Compartilhamento de Dados com Terceiros</h3>
        </div>
        <p>
          Como não coletamos nem temos acesso aos seus dados ou às suas chaves de criptografia, nenhuma
          informação de usuários ou pacientes é vendida, alugada, compartilhada ou divulgada a terceiros
          sob qualquer circunstância. O aplicativo também não utiliza rastreadores publicitários.
        </p>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">manage_accounts</span>
          <h3>5. Retenção, Controle e Exclusão de Dados</h3>
        </div>
        <p>
          O usuário detém controle integral sobre todos os dados armazenados:
        </p>
        <ul class="legal-list">
          <li>
            <strong>Exportação e Criptografia:</strong> É possível ativar ou desativar a criptografia do
            banco de dados, exportar o banco em formato <code>.sqlite</code> ou relatórios em formato
            Excel (<code>.xlsx</code>) a qualquer momento.
          </li>
          <li>
            <strong>Desconexão da Conta Google:</strong> O vínculo com o Google Drive pode ser encerrado
            imediatamente na página de Configurações do aplicativo ou nas configurações de segurança da
            sua Conta Google. Ao desconectar-se do Google, o desbloqueio de um banco criptografado passará
            a exigir a senha de acesso/recuperação cadastrada.
          </li>
          <li>
            <strong>Exclusão Total:</strong> O usuário pode apagar permanentemente todos os dados locais
            utilizando a opção "Apagar Banco" na página de Configurações (ou na tela de desbloqueio, caso
            tenha esquecido a senha), bem como excluir os arquivos de backup diretamente em sua conta do
            Google Drive.
          </li>
        </ul>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">verified_user</span>
          <h3>6. Conformidade com a Política do Google (Limited Use)</h3>
        </div>
        <p>
          O uso e a transferência pelo SGPsic de informações recebidas das APIs do Google para qualquer
          outro aplicativo estarão de acordo com a
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Política de Dados do Usuário dos Serviços de API do Google
          </a>,
          incluindo os requisitos de Uso Limitado (Limited Use).
        </p>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">mail</span>
          <h3>Contato, Feedback e Código-Fonte</h3>
        </div>
        <p v-if="feedbackFormUrl">
          Para enviar sugestões de melhorias, tirar dúvidas ou relatar erros de forma simples (sem precisar de conta no GitHub), utilize nosso
          <a
            :href="feedbackFormUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            formulário de feedback e suporte
          </a>.
        </p>
        <p v-if="contactEmail">
          Para dúvidas técnicas, suporte ou questões relacionadas à privacidade e aos Termos de Serviço,
          entre em contato através do e-mail: {{ contactEmail }}.
        </p>
        <p v-if="githubRepoUrl">
          O código-fonte aberto do projeto está disponível no
          <a
            :href="githubRepoUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            repositório oficial no GitHub
          </a><template v-if="githubIssuesUrl">. Para contribuições técnicas ou reporte de bugs, você também pode abrir uma issue em
            <a
              :href="githubIssuesUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Issues
            </a></template>.
        </p>
        <p v-if="!feedbackFormUrl && !contactEmail && !githubRepoUrl">
          Para dúvidas técnicas, suporte ou questões relacionadas à privacidade e aos Termos de Serviço,
          entre em contato com o administrador responsável por esta instância.
        </p>
      </section>
    </div>
  </main>
</template>
