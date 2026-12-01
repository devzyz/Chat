#ifndef AUTHFRIENDDIALOG_H
#define AUTHFRIENDDIALOG_H

#include <QDialog>
#include <memory>
#include "userdata.h"

namespace Ui {
class AuthFriendDialog;
}

// 展示收到的好友申请，支持同意、拒绝或取消编辑。
class AuthFriendDialog : public QDialog {
    Q_OBJECT

public:
    /** @brief 初始化对象，用于编辑好友审批资料并发送确认请求。 */
    explicit AuthFriendDialog(QWidget* parent = nullptr);
    /** @brief 释放本对象持有的界面或运行资源，Qt 子对象按所有权关系清理。 */
    ~AuthFriendDialog();
    // 绑定申请人及表单打开时的版本，按服务端能力和版本控制审批按钮。
    void setApplyInfo(std::shared_ptr<ApplyInfo> applyinfo);

private slots:
    // 关闭审批表单并放弃本次编辑。
    void authApplyCancel();
    /** @brief 提交好友审批及双方备注资料。 */
    void authApplySure();

private:
    /** @brief 使用打开表单时的版本执行同意或拒绝。 */
    void manageApplication(const QString& operation);
    Ui::AuthFriendDialog* ui;
    QString _revision;
    bool _busy = false;
    // 用于保存申请人的信息
    std::shared_ptr<ApplyInfo> _apply_info;
};

#endif // AUTHFRIENDDIALOG_H
