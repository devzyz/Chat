#ifndef CHATUSERITEM_H
#define CHATUSERITEM_H

#include <QWidget>
#include "listitembase.h"
#include "userdata.h"
#include <memory>

namespace Ui {
class ChatUserItem;
}

/** @brief 展示单个会话的联系人头像、消息摘要与未读提醒。 */
class ChatUserItem : public ListItemBase {
    Q_OBJECT

public:
    /** @brief 初始化对象，用于展示会话资料、最新消息和未读数。 */
    explicit ChatUserItem(QWidget* parent = nullptr);
    /** @brief 释放本对象持有的界面或运行资源，Qt 子对象按所有权关系清理。 */
    ~ChatUserItem();
    /** @brief 返回当前条目建议尺寸，供列表布局使用。 */
    QSize sizeHint() const override;

    // 绑定会话资料，按私聊或群聊类型刷新列表摘要。
    void setChatInfo(std::shared_ptr<ChatInfo> chat_info);
    /** @brief 返回条目持有的会话共享引用，调用方可延长数据对象生命周期。 */
    std::shared_ptr<ChatInfo> getChatInfo();
    /** @brief 从存储摘要同时更新内容和日期，空会话清除旧时间。 */
    void setSummary(const QString& text, qint64 sentAt);
    // 未读数大于零时显示计数，否则隐藏提醒。
    void showNewMsgTip();
    /** @brief 用账号存储返回的绝对数量刷新提醒，不依赖控件收到通知的次数。 */
    void setNewMsgCount(qint64 count);

private:
    Ui::ChatUserItem* ui;
    std::shared_ptr<ChatInfo> _chat_info;
    qint64 _new_msg_count;
};

#endif // CHATUSERITEM_H
