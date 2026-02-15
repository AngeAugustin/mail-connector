"""
Connecteur pour Email (IMAP)
"""
import imaplib
import email
import re
import base64
from email.header import decode_header
from typing import Dict, Any, Optional, Tuple, List
from .base_connector import BaseConnector

# Noms alternatifs des dossiers selon les fournisseurs (Gmail, Outlook, etc.)
MAILBOX_ALTERNATIVES = {
    'Sent': ['Sent', 'Sent Mail', 'Sent Items', '[Gmail]/Sent Mail', 'INBOX.Sent'],
    'Drafts': ['Drafts', '[Gmail]/Drafts', 'Brouillons', 'INBOX.Drafts'],
    'Spam': ['Spam', 'Junk', 'Junk E-mail', 'Junk Email', '[Gmail]/Spam', 'INBOX.Spam'],
    'Junk': ['Junk', 'Junk E-mail', 'Junk Email', 'Spam', '[Gmail]/Spam'],
    'Trash': ['Trash', 'Deleted', 'Deleted Items', 'Bin', '[Gmail]/Trash', 'INBOX.Trash', 'Corbeille'],
}

# Mapping logique -> attributs IMAP (\\Sent, \\Draft, \\Junk, \\Trash)
MAILBOX_IMAP_ATTRS = {
    'Sent': (r'\\Sent', ('sent', 'envoy')),
    'Drafts': (r'\\Draft', ('draft', 'brouillon')),
    'Spam': (r'\\Junk', ('spam', 'junk', 'indésirable')),
    'Junk': (r'\\Junk', ('junk', 'spam', 'indésirable')),
    'Trash': (r'\\Trash', ('trash', 'deleted', 'corbeille', 'supprim')),
}


class EmailConnector(BaseConnector):
    """Connecteur pour récupérer des emails via IMAP"""
    
    def _get_connection(self):
        if not self.credentials:
            raise ValueError("Credentials Email requis")
        
        host = self.credentials.get('host', self.config.get('host', 'imap.gmail.com'))
        port = self.credentials.get('port', self.config.get('port', 993))
        username = self.credentials.get('username', self.config.get('username'))
        password = self.credentials.get('password', self.config.get('password'))
        use_ssl = self.config.get('use_ssl', True)
        
        if use_ssl:
            mail = imaplib.IMAP4_SSL(host, port)
        else:
            mail = imaplib.IMAP4(host, port)
        
        mail.login(username, password)
        return mail
    
    def _decode_mime_words(self, s):
        decoded_fragments = decode_header(s)
        decoded_str = ''
        for fragment, encoding in decoded_fragments:
            if isinstance(fragment, bytes):
                decoded_str += fragment.decode(encoding or 'utf-8', errors='ignore')
            else:
                decoded_str += fragment
        return decoded_str
    
    def _parse_email(self, msg_data) -> Dict[str, Any]:
        if not msg_data or not isinstance(msg_data, (list, tuple)):
            raise ValueError("Format de données email invalide")
        
        first_item = msg_data[0] if isinstance(msg_data, list) else msg_data
        if not isinstance(first_item, (list, tuple)) or len(first_item) < 2:
            raise ValueError("Structure de données email invalide")
        
        email_content = first_item[1]
        if not email_content:
            raise ValueError("Contenu email vide")
        
        if isinstance(email_content, bytes):
            msg = email.message_from_bytes(email_content)
        else:
            msg = email.message_from_string(str(email_content))
        
        subject = self._decode_mime_words(msg.get('Subject', ''))
        from_addr = self._decode_mime_words(msg.get('From', ''))
        to_addr = self._decode_mime_words(msg.get('To', ''))
        date = msg.get('Date', '')
        message_id = msg.get('Message-ID', '')
        
        body = ''
        attachments: List[Dict[str, Any]] = []
        if msg.is_multipart():
            for part in msg.walk():
                content_type = part.get_content_type()
                if content_type == 'text/plain':
                    if not body:
                        try:
                            body = part.get_payload(decode=True).decode('utf-8', errors='ignore')
                        except Exception:
                            pass
                    continue
                if content_type == 'text/html' and not body:
                    try:
                        body = part.get_payload(decode=True).decode('utf-8', errors='ignore')
                    except Exception:
                        pass
                    continue
                # Pièce jointe : filename ou Content-Disposition attachment
                filename = part.get_filename()
                disp = part.get('Content-Disposition', '') or ''
                if filename or 'attachment' in disp.lower():
                    try:
                        raw = part.get_payload(decode=True)
                        if raw is not None:
                            content_b64 = base64.b64encode(raw).decode('ascii')
                            name = filename
                            if name is None:
                                name = part.get_param('name', header='content-disposition') or 'attachment'
                            if isinstance(name, tuple):
                                name = name[0] or 'attachment'
                            name = self._decode_mime_words(str(name)) if name else 'attachment'
                            attachments.append({
                                'filename': name,
                                'content_type': content_type,
                                'content_base64': content_b64,
                                'size': len(raw),
                            })
                    except Exception:
                        pass
        else:
            try:
                body = msg.get_payload(decode=True).decode('utf-8', errors='ignore')
            except Exception:
                pass

        return {
            'subject': subject,
            'from': from_addr,
            'to': to_addr,
            'date': date,
            'message_id': message_id,
            'body': body[:1000] if body else '',
            'body_preview': body[:200] if body else '',
            'attachments': attachments,
        }
    
    def _parse_list_line(self, line: bytes) -> Optional[Tuple[str, str]]:
        """
        Parse une ligne de réponse LIST (flags, nom du dossier).
        Retourne (flags, nom) ou None. Format: (flags) "delim" "name"
        """
        try:
            line_str = line.decode('utf-8', errors='replace').strip()
        except Exception:
            return None
        # Extraire flags: entre ( et )
        flags_match = re.match(r'\(([^)]*)\)', line_str)
        if not flags_match:
            return None
        flags = flags_match.group(1)
        rest = line_str[flags_match.end():].strip()
        # Rest = "delim" "name"  -> on prend la dernière chaîne entre guillemets (le nom)
        parts = rest.split('"')
        if len(parts) >= 4:
            # parts[0] vide, parts[1]=delim, parts[2]=espaces, parts[3]=nom du dossier
            name = parts[-2].replace('\\"', '"').strip() if len(parts) >= 2 else ''
            if name:
                return (flags, name)
        # Variante: nom en atom (sans guillemets)
        atom_match = re.search(r'"\s+(\S+)\s*$', rest)
        if atom_match:
            return (flags, atom_match.group(1).strip())
        return None

    def _list_mailboxes(self, mail) -> List[Tuple[str, str]]:
        """Liste les dossiers: [(flags, name), ...]."""
        result = []
        status, data = mail.list()
        if status != 'OK' or not data:
            return result
        for line in data:
            if not isinstance(line, bytes):
                continue
            parsed = self._parse_list_line(line)
            if parsed:
                result.append(parsed)
        return result

    def _resolve_mailbox_from_list(self, mail, logical: str) -> Optional[str]:
        """
        Trouve le nom réel du dossier (ex. Sent) en listant les boîtes
        et en cherchant l'attribut IMAP (\\Sent) ou un nom contenant le mot-clé.
        """
        attrs_and_keywords = MAILBOX_IMAP_ATTRS.get(logical)
        if not attrs_and_keywords:
            return None
        attr_pattern, keywords = attrs_and_keywords
        mailboxes = self._list_mailboxes(mail)
        # 1) Préférer un dossier avec l'attribut IMAP (ex. \Sent)
        for flags, name in mailboxes:
            if re.search(attr_pattern, flags, re.IGNORECASE):
                return name
        # 2) Sinon premier dossier dont le nom contient un mot-clé
        for flags, name in mailboxes:
            name_lower = name.lower()
            if any(kw in name_lower for kw in keywords):
                return name
        return None

    def _select_mailbox_encoded(self, mailbox: str) -> str:
        """
        Retourne le nom de boîte à envoyer à SELECT. Les noms contenant des caractères
        spéciaux (espace, [, ], /) sont entre guillemets pour éviter "Could not parse command".
        """
        if not mailbox or (mailbox.startswith('"') and mailbox.endswith('"')):
            return mailbox
        if any(c in mailbox for c in ' []/"'):
            return '"' + mailbox.replace('\\', '\\\\').replace('"', '\\"') + '"'
        return mailbox

    def _try_select_mailbox(self, mail, mailbox: str) -> Tuple[bool, Optional[str]]:
        """
        Sélectionne une boîte aux lettres. Essaie: nom direct, noms alternatifs,
        puis résolution via LIST (dossier avec attribut \\Sent, etc.).
        Returns (success, selected_mailbox_name).
        """
        # 1) Essai direct (avec guillemets si besoin)
        to_send = self._select_mailbox_encoded(mailbox)
        try:
            status, _ = mail.select(to_send)
            if status == 'OK':
                return True, mailbox
        except imaplib.IMAP4.error:
            pass

        # 2) Noms alternatifs
        for alt in MAILBOX_ALTERNATIVES.get(mailbox, []):
            if alt == mailbox:
                continue
            to_send_alt = self._select_mailbox_encoded(alt)
            try:
                status, _ = mail.select(to_send_alt)
                if status == 'OK':
                    return True, alt
            except imaplib.IMAP4.error:
                continue

        # 3) Résolution via LIST: récupérer le nom réel du dossier (ex. Sent -> [Gmail]/Sent Mail)
        resolved = self._resolve_mailbox_from_list(mail, mailbox)
        if resolved:
            to_send_res = self._select_mailbox_encoded(resolved)
            try:
                status, _ = mail.select(to_send_res)
                if status == 'OK':
                    return True, resolved
            except imaplib.IMAP4.error:
                pass

        return False, None

    def test_connection(self) -> Dict[str, Any]:
        try:
            mail = self._get_connection()
            status, mailboxes = mail.list()
            mail.logout()
            if status == 'OK':
                return {
                    'success': True,
                    'details': {'mailboxes_count': len(mailboxes) if mailboxes else 0}
                }
            return {'success': False, 'error': 'Impossible de lister les boîtes aux lettres'}
        except imaplib.IMAP4.error as e:
            return {'success': False, 'error': f'Erreur IMAP: {str(e)}'}
        except Exception as e:
            return {'success': False, 'error': str(e)}

    def _filter_ids_with_attachment(self, mail, email_ids: List) -> List:
        """Ne garde que les IDs de messages ayant une pièce jointe (multipart ou disposition attachment)."""
        if not email_ids:
            return []
        id_list = ','.join(
            eid.decode('utf-8') if isinstance(eid, bytes) else str(eid)
            for eid in email_ids
        )
        try:
            status, data = mail.fetch(id_list, '(BODYSTRUCTURE)')
            if status != 'OK' or not data:
                return list(email_ids)
        except Exception:
            return list(email_ids)
        has_attachment = {}
        for item in data:
            if not isinstance(item, (tuple, list)):
                continue
            # Réponse peut être (bytes, bytes) ou un seul élément
            part = item[0] if len(item) >= 1 else None
            if part is None:
                continue
            if isinstance(part, bytes):
                part = part.decode('utf-8', errors='ignore')
            else:
                part = str(part)
            # Assembler si la réponse est découpée (ex. suite dans item[1])
            if len(item) >= 2 and item[1]:
                extra = item[1]
                if isinstance(extra, bytes):
                    part += extra.decode('utf-8', errors='ignore')
                else:
                    part += str(extra)
            # Réponse type: "1 (BODYSTRUCTURE ((\"text\" \"plain\" ...) \"mixed\"))" ou "1 (BODYSTRUCTURE (..."
            match = re.match(r'(\d+)\s*\(BODYSTRUCTURE\s+(.+)', part, re.DOTALL | re.IGNORECASE)
            if not match:
                continue
            msg_id, structure = match.group(1), match.group(2).lower()
            # multipart/mixed, multipart/alternative, ou disposition attachment
            has_attachment[msg_id] = (
                'mixed' in structure
                or 'attachment' in structure
                or 'multipart' in structure
            )
        filtered = [
            eid for eid in email_ids
            if has_attachment.get(
                eid.decode('utf-8') if isinstance(eid, bytes) else str(eid),
                False
            )
        ]
        # Si le filtre a tout enlevé alors qu'on avait des IDs, le format serveur est peut‑être différent : ne pas filtrer
        if not filtered and email_ids:
            return list(email_ids)
        return filtered

    def fetch_data(self, **kwargs) -> Dict[str, Any]:
        try:
            mail = self._get_connection()
            mailbox = kwargs.get('mailbox', self.config.get('mailbox', 'INBOX'))
            limit_raw = kwargs.get('limit', self.config.get('limit', 10))
            try:
                limit = int(limit_raw) if limit_raw else 10
            except (ValueError, TypeError):
                limit = 10
            search_criteria = kwargs.get('search_criteria', self.config.get('search_criteria', 'ALL'))

            # BODYSTRUCTURE n'est pas supporté par tous les serveurs (ex. Gmail) dans SEARCH :
            # on l'enlève de la commande et on filtre après FETCH par BODYSTRUCTURE.
            filter_has_attachment = False
            search_criteria_imap = search_criteria
            if search_criteria:
                pattern = re.compile(r'\s*BODYSTRUCTURE\s+MULTIPART\s*', re.IGNORECASE)
                if pattern.search(search_criteria_imap):
                    filter_has_attachment = True
                    search_criteria_imap = pattern.sub(' ', search_criteria_imap).strip()
                    search_criteria_imap = re.sub(r'\s+', ' ', search_criteria_imap) or 'ALL'

            ok, selected_mailbox = self._try_select_mailbox(mail, mailbox)
            if not ok:
                mail.logout()
                return {
                    'success': False,
                    'error': f'Impossible de sélectionner la boîte: {mailbox}. Pour Gmail, utilisez "Autre" et saisissez par ex. [Gmail]/Sent Mail.',
                    'data': [],
                    'count': 0
                }
            mailbox = selected_mailbox

            status, message_ids = mail.search(None, search_criteria_imap)
            if status != 'OK':
                mail.logout()
                return {'success': False, 'error': f'Erreur recherche: {search_criteria_imap}', 'data': [], 'count': 0}

            if not message_ids or not message_ids[0]:
                mail.logout()
                return {
                    'success': True, 'data': [], 'count': 0,
                    'details': {'mailbox': mailbox, 'search_criteria': search_criteria, 'total_found': 0}
                }

            email_ids = message_ids[0].split()

            if filter_has_attachment and email_ids:
                email_ids = self._filter_ids_with_attachment(mail, email_ids)

            if limit and limit > 0:
                email_ids = email_ids[-limit:]
            
            emails = []
            for email_id in email_ids:
                try:
                    status, msg_data = mail.fetch(email_id, '(RFC822)')
                    if status != 'OK' or not msg_data or not msg_data[0]:
                        continue
                    parsed_email = self._parse_email(msg_data[0])
                    parsed_email['uid'] = email_id.decode('utf-8') if isinstance(email_id, bytes) else str(email_id)
                    emails.append(parsed_email)
                except Exception:
                    continue
            
            mail.logout()
            normalized_data = self.normalize_data(emails)
            return {
                'success': True,
                'data': normalized_data,
                'count': len(normalized_data),
                'details': {'mailbox': mailbox, 'search_criteria': search_criteria, 'total_found': len(email_ids)}
            }
        except imaplib.IMAP4.error as e:
            return {'success': False, 'error': f'Erreur IMAP: {str(e)}', 'data': [], 'count': 0}
        except Exception as e:
            return {'success': False, 'error': str(e), 'data': [], 'count': 0}
