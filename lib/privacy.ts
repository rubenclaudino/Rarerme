import type { Lang } from './i18n';

/** What the privacy page says. Keep it true: change it together with what the app stores (db/schema.sql, lib/accounts.ts). */
type Section = { title: string; text: string[]; when?: 'email' };
export const PRIVACY: Record<Lang, { title: string; updated: string; back: string; link: string; sections: Section[] }> = {
  en: {
    title: 'Your privacy',
    updated: 'Last changed on 29 December 2026.',
    back: 'Back to RarerMe',
    link: 'Privacy',
    sections: [
      {
        title: 'What we store',
        text: [
          'Your answers, the day you gave each one, the day you first played, and whether you agreed to the personal questions. They are kept under a random number, with no name or address.',
          'That number is also in a cookie on your device, so that you can come back to your answers. It lasts for a year. Your device also remembers your language, your sound setting and which questions you skipped.',
        ],
      },
      {
        title: 'What we do with it',
        text: [
          'We count how many people gave each answer, to show how rare yours are. Other players only see totals, never who gave an answer. While few people have played, someone who knows you might still guess that an answer is yours. The result that finds players like you never uses the personal questions.',
          'The leaderboard shows how rare players are over all their answers, and how many players there are. It never shows who they are or what they answered. Personal questions count towards it only once 20 people have answered them.',
          'We do not show adverts, sell your answers or use tracking tools.',
        ],
      },
      {
        title: 'Personal questions',
        text: [
          'Some questions can hint at your health, ethnicity or religion. We ask for your permission first, and without it we do not ask or store them. Their results stay hidden until 20 people have answered, and they are never put on your card.',
          'To change your mind, delete your answers and start again.',
        ],
      },
      {
        title: 'If you sign in with Google',
        text: [
          'You can play without signing in. If you do sign in, Google tells us your account number and email address, but not your name. We ignore the address. We turn the number into a scrambled key that recognises you next time, and store only that key.',
          'The key connects your Google account to your answers. That is what lets you carry on from another device, and it means that your answers are not fully anonymous once you sign in.',
        ],
      },
      {
        title: 'If you sign in by email',
        when: 'email',
        text: [
          'We send your address to Resend, the service that delivers your code. We store only a scrambled key made from the address, and a scrambled copy of the code. Codes stop working after 10 minutes. Their scrambled records are cleared once they are a day old and another code is sent, even if you delete your answers.',
        ],
      },
      {
        title: 'Where it is kept',
        text: [
          'The app and its database run on servers of Render in Frankfurt, Germany. Like any web host, Render handles the internet address of your device when you visit. We do not store that address with your answers.',
        ],
      },
      {
        title: 'How to delete everything',
        text: [
          'Open the start screen, choose "Delete", then "Delete my answers". This removes your answers and your sign-in from our database straight away, and cannot be undone. Until you do this, we keep them.',
          'If you sign out or choose "New player", your answers stay in the count. After you sign out you can sign in again to delete them. If you played as a guest and lose the cookie, or choose "New player", we cannot tell which answers were yours, so delete them first if you want them gone.',
        ],
      },
    ],
  },
  pt: {
    title: 'Sua privacidade',
    updated: 'Última mudança em 29 de dezembro de 2026.',
    back: 'Voltar ao RarerMe',
    link: 'Privacidade',
    sections: [
      {
        title: 'O que guardamos',
        text: [
          'Suas respostas, o dia de cada uma, o dia em que você jogou pela primeira vez e se aceitou as perguntas pessoais. Tudo fica ligado a um número aleatório, sem nome nem endereço.',
          'Esse número também fica em um cookie no seu aparelho, para você poder voltar às suas respostas. Ele dura um ano. Seu aparelho também lembra o idioma, o som e as perguntas que você pulou.',
        ],
      },
      {
        title: 'O que fazemos com isso',
        text: [
          'Contamos quantas pessoas deram cada resposta, para mostrar a raridade das suas. As outras pessoas só veem totais, nunca quem respondeu. Enquanto pouca gente tiver jogado, alguém que conhece você ainda pode adivinhar que uma resposta é sua. O resultado que procura pessoas como você nunca usa as perguntas pessoais.',
          'O ranking mostra a raridade dos jogadores em todas as respostas e quantos jogadores existem. Ele nunca mostra quem são nem o que responderam. As perguntas pessoais só contam depois que 20 pessoas respondem.',
          'Não mostramos anúncios, não vendemos suas respostas e não usamos ferramentas de rastreamento.',
        ],
      },
      {
        title: 'Perguntas pessoais',
        text: [
          'Algumas perguntas podem dar pistas sobre sua saúde, etnia ou religião. Pedimos sua permissão antes e, sem ela, não perguntamos nem guardamos nada disso. O resultado delas só aparece depois de 20 respostas, e elas nunca aparecem no seu cartão.',
          'Para mudar de ideia, apague suas respostas e comece de novo.',
        ],
      },
      {
        title: 'Se você entrar com o Google',
        text: [
          'Você pode jogar sem entrar. Se entrar, o Google nos informa o número da sua conta e seu e-mail, mas não seu nome. Ignoramos o e-mail. Transformamos o número em uma chave embaralhada, que reconhece você da próxima vez, e guardamos só essa chave.',
          'A chave liga sua conta do Google às suas respostas. É ela que permite continuar em outro aparelho, e por isso suas respostas não são totalmente anônimas depois que você entra.',
        ],
      },
      {
        title: 'Se você entrar por e-mail',
        when: 'email',
        text: [
          'Enviamos seu e-mail ao Resend, o serviço que entrega o código. Guardamos só uma chave embaralhada feita a partir do e-mail e uma cópia embaralhada do código. O código vale por 10 minutos. Esses registros embaralhados são limpos depois de um dia, quando outro código é enviado, mesmo que você apague suas respostas.',
        ],
      },
      {
        title: 'Onde fica guardado',
        text: [
          'O aplicativo e o banco de dados ficam em servidores da Render em Frankfurt, na Alemanha. Como qualquer serviço de hospedagem, a Render recebe o endereço de internet do seu aparelho quando você visita o site. Nós não guardamos esse endereço com as suas respostas.',
        ],
      },
      {
        title: 'Como apagar tudo',
        text: [
          'Abra a tela inicial, escolha "Apagar" e depois "Apagar minhas respostas". Isso remove na hora suas respostas e seu acesso do nosso banco de dados, e não dá para desfazer. Até você fazer isso, nós guardamos tudo.',
          'Se você sair ou escolher "Outra pessoa", suas respostas continuam na contagem. Depois de sair, você pode entrar de novo para apagar. Se você jogou sem conta e perder o cookie, ou escolher "Outra pessoa", não temos como saber quais respostas eram suas. Por isso, apague antes se não quiser deixá-las.',
        ],
      },
    ],
  },
};
